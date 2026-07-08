'use client'

// Replay do voo: mini-mapa + slider + play em 1×/4×/10×.
import {
  BaseMapSwitcher,
  enabledBaseMaps,
  initialBaseMap,
} from '@components/map/BaseMapSwitcher'
import { Button, Select } from '@designSystem/index'
import { useIncidentPoints } from '@hooks/useIncidents'
import { flagsAtom } from '@store/flags'
import {
  type BaseMapId,
  createMap,
  type GeoJSONSource,
  maplibregl,
  type MapLibreMap,
  type Marker,
  setBaseMap,
} from '@utils/map'
import { useAtomValue } from 'jotai'
import { useEffect, useRef, useState } from 'react'

const fmt = (d?: string | null) => (d ? new Date(d).toLocaleString('pt-BR') : '—')

export function Replay({ incidentId }: { incidentId: string }) {
  const { data: points = [] } = useIncidentPoints(incidentId)
  const [idx, setIdx] = useState(0)
  const [playing, setPlaying] = useState(false)
  const [speed, setSpeed] = useState(4)
  const mapRef = useRef<MapLibreMap | null>(null)
  const containerRef = useRef<HTMLDivElement | null>(null)
  const markerRef = useRef<Marker | null>(null)
  const readyRef = useRef(false)
  const flags = useAtomValue(flagsAtom)
  const [basemap, setBasemap] = useState<BaseMapId>(() =>
    initialBaseMap(enabledBaseMaps(flags)),
  )

  // Re-adiciona a linha do replay após setStyle (a source é descartada).
  // Idempotente. O marcador é DOM e sobrevive ao setStyle.
  function addReplayLayer(map: MapLibreMap) {
    if (map.getSource('replay')) return
    map.addSource('replay', {
      type: 'geojson',
      data: { type: 'FeatureCollection', features: [] },
    })
    map.addLayer({
      id: 'replay',
      type: 'line',
      source: 'replay',
      paint: { 'line-color': '#f43f5e', 'line-width': 2.5 },
    })
  }

  useEffect(() => {
    if (!points.length || !containerRef.current || mapRef.current) return
    const map = createMap(
      containerRef.current,
      [points[0].lon, points[0].lat],
      13.5,
      basemap,
    )
    mapRef.current = map
    map.on('load', () => {
      addReplayLayer(map)
      const el = document.createElement('div')
      el.className = 'drone-marker'
      el.innerHTML =
        '<svg viewBox="0 0 26 26"><path d="M13 3 L18 18 L13 14.5 L8 18 Z" fill="#f43f5e"/></svg>'
      markerRef.current = new maplibregl.Marker({ element: el })
        .setLngLat([points[0].lon, points[0].lat])
        .addTo(map)
      const lats = points.map((p) => p.lat)
      const lons = points.map((p) => p.lon)
      map.fitBounds(
        [
          [Math.min(...lons), Math.min(...lats)],
          [Math.max(...lons), Math.max(...lats)],
        ],
        { padding: 40 },
      )
      readyRef.current = true
      setIdx(points.length - 1)
    })
    return () => {
      map.remove()
      mapRef.current = null
      readyRef.current = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [points])

  // Troca de base map preservando a linha do replay (ver page.tsx). Depois de
  // repor a source, força o redesenho da trilha pelo idx atual.
  useEffect(() => {
    const map = mapRef.current
    if (!map || !readyRef.current) return
    setBaseMap(map, basemap, () => {
      addReplayLayer(map)
      redraw(map, idx) // repovoa a trilha com o frame atual
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [basemap])

  function redraw(map: MapLibreMap, i: number) {
    if (!points.length) return
    const source = map.getSource('replay') as GeoJSONSource | undefined
    if (!source) return
    const upto = points.slice(0, i + 1)
    source.setData({
      type: 'FeatureCollection',
      features: [
        {
          type: 'Feature',
          properties: {},
          geometry: {
            type: 'LineString',
            coordinates: upto.map((p) => [p.lon, p.lat]),
          },
        },
      ],
    })
    const cur = points[Math.min(i, points.length - 1)]
    markerRef.current?.setLngLat([cur.lon, cur.lat])
  }

  useEffect(() => {
    const map = mapRef.current
    if (!map) return
    redraw(map, idx)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [idx, points])

  useEffect(() => {
    if (!playing) return
    const t = setInterval(
      () =>
        setIdx((i) => {
          if (i + speed >= points.length) {
            setPlaying(false)
            return points.length - 1
          }
          return i + speed
        }),
      100,
    )
    return () => clearInterval(t)
  }, [playing, speed, points.length])

  if (!points.length)
    return <p className="text-muted">Sem pontos de trilha para este incidente.</p>

  const cur = points[Math.min(idx, points.length - 1)]
  return (
    <>
      <div className="relative">
        <BaseMapSwitcher value={basemap} onChange={setBasemap} />
        <div
          ref={containerRef}
          className="h-[300px] overflow-hidden rounded-lg border border-borda"
        />
      </div>
      <div className="flex items-center gap-3 py-2.5">
        <Button
          variant="ghost"
          onClick={() => {
            if (idx >= points.length - 1) setIdx(0)
            setPlaying(!playing)
          }}
        >
          {playing ? '⏸' : '▶'}
        </Button>
        <input
          type="range"
          className="flex-1"
          min={0}
          max={points.length - 1}
          value={idx}
          onChange={(e) => setIdx(Number(e.target.value))}
        />
        <Select
          className="w-[70px]"
          value={speed}
          onChange={(e) => setSpeed(Number(e.target.value))}
        >
          <option value={1}>1×</option>
          <option value={4}>4×</option>
          <option value={10}>10×</option>
        </Select>
      </div>
      <div className="font-mono text-muted text-xs">
        {fmt(cur.ts)} · {cur.lat.toFixed(5)}, {cur.lon.toFixed(5)} · alt{' '}
        {Math.round(cur.alt_m ?? 0)} m
        {cur.pilot_lat
          ? ` · piloto: ${cur.pilot_lat.toFixed(5)}, ${cur.pilot_lon?.toFixed(5)}`
          : ''}
      </div>
    </>
  )
}
