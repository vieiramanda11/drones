'use client'

// Página pública do link compartilhável: a PM abre no celular, sem login, e
// vê a posição ao vivo do drone daquele incidente (e nada mais do tenant).
import {
  BaseMapSwitcher,
  enabledBaseMaps,
  initialBaseMap,
} from '@components/map/BaseMapSwitcher'
import { Badge, Card } from '@designSystem/index'
import { publicFetch } from '@utils/api'
import {
  type BaseMapId,
  createMap,
  droneMarkerEl,
  type GeoJSONSource,
  maplibregl,
  type MapLibreMap,
  type Marker,
  setBaseMap,
} from '@utils/map'
import { connectSocket } from '@utils/socket'
import { useParams } from 'next/navigation'
import { useEffect, useRef, useState } from 'react'
import type { Flags, ShareData, Track, TrackEvent } from '@/types/api'

// A página pública não tem flags autenticadas: habilita ruas/escuro/satélite
// por padrão (nunca os provedores por chave).
const SHARE_FLAGS: Flags = {
  map_dark: true,
  map_satellite: true,
  map_provider_maptiler: false,
  adsb_traffic: false,
  sisant_enrichment: false,
}

const fmt = (d?: string | null) => (d ? new Date(d).toLocaleString('pt-BR') : '—')

export default function SharePage() {
  const { token } = useParams<{ token: string }>()
  const [data, setData] = useState<ShareData | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [live, setLive] = useState<Track | null>(null)
  const mapRef = useRef<MapLibreMap | null>(null)
  const containerRef = useRef<HTMLDivElement | null>(null)
  const markerRef = useRef<Marker | null>(null)
  const trailRef = useRef<[number, number][]>([])
  const readyRef = useRef(false)
  const redrawRef = useRef<() => void>(() => {})
  const addTrailLayerRef = useRef<() => void>(() => {})
  const [basemap, setBasemap] = useState<BaseMapId>(() =>
    initialBaseMap(enabledBaseMaps(SHARE_FLAGS)),
  )

  useEffect(() => {
    if (!token) return
    publicFetch<ShareData>(`/api/public/share/${token}`)
      .then(setData)
      .catch(() => setError('Link inválido ou expirado'))
  }, [token])

  useEffect(() => {
    if (!data || !containerRef.current || mapRef.current) return
    const { incident, points, live: initial } = data
    const start = initial ??
      points[points.length - 1] ?? { lat: incident.site_lat, lon: incident.site_lon }
    const map = createMap(containerRef.current, [start.lon, start.lat], 14, basemap)
    mapRef.current = map
    trailRef.current = points.map((p) => [p.lon, p.lat])

    function redraw() {
      const source = map.getSource('trail') as GeoJSONSource | undefined
      source?.setData({
        type: 'FeatureCollection',
        features: [
          {
            type: 'Feature',
            properties: {},
            geometry: { type: 'LineString', coordinates: trailRef.current },
          },
        ],
      })
    }
    redrawRef.current = redraw

    // Re-adiciona a source da trilha (descartada no setStyle). Idempotente.
    function addTrailLayer() {
      if (map.getSource('trail')) return
      map.addSource('trail', {
        type: 'geojson',
        data: { type: 'FeatureCollection', features: [] },
      })
      map.addLayer({
        id: 'trail',
        type: 'line',
        source: 'trail',
        paint: { 'line-color': '#f43f5e', 'line-width': 2.5 },
      })
    }
    addTrailLayerRef.current = addTrailLayer

    map.on('load', () => {
      addTrailLayer()
      redraw()
      markerRef.current = new maplibregl.Marker({
        element: droneMarkerEl(incident.autorizado),
      })
        .setLngLat([start.lon, start.lat])
        .addTo(map)
      readyRef.current = true
    })
    if (initial) setLive(initial)

    const s = connectSocket({ shareToken: token })
    s.on('track', (m: TrackEvent) => {
      setLive(m.track)
      trailRef.current = [
        ...trailRef.current,
        [m.track.lon, m.track.lat] as [number, number],
      ].slice(-1000)
      markerRef.current?.setLngLat([m.track.lon, m.track.lat])
      redraw()
    })
    s.on('track_end', () => setLive(null))

    return () => {
      s.disconnect()
      map.remove()
      mapRef.current = null
      readyRef.current = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data])

  // Troca de base map preservando a trilha (ver page.tsx). O marcador é DOM e
  // sobrevive ao setStyle; só repomos a source da trilha e a redesenhamos.
  useEffect(() => {
    const map = mapRef.current
    if (!map || !readyRef.current) return
    setBaseMap(map, basemap, () => {
      addTrailLayerRef.current()
      redrawRef.current()
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [basemap])

  if (error)
    return (
      <div className="grid h-full place-items-center">
        <Card>{error}</Card>
      </div>
    )
  if (!data)
    return (
      <div className="grid h-full place-items-center">
        <Card>Carregando…</Card>
      </div>
    )
  const { incident } = data

  return (
    <div className="flex h-full flex-col">
      <header className="flex h-[52px] items-center gap-4 border-borda border-b bg-panel px-4">
        <div className="font-bold tracking-[0.5px]">
          SENTINELA<span className="text-accent">▲</span>
        </div>
        <div>
          <b>Alerta compartilhado</b> — {incident.site_nome} · zona{' '}
          {incident.geofence_nome}
        </div>
        <Badge variant={incident.autorizado} className="ml-auto">
          {incident.autorizado === 'nao_autorizado'
            ? 'NÃO AUTORIZADO'
            : incident.autorizado}
        </Badge>
      </header>
      <main className="relative min-h-0 flex-1">
        <div className="absolute inset-0">
          <div ref={containerRef} className="h-full w-full" />
        </div>
        <BaseMapSwitcher value={basemap} onChange={setBasemap} flags={SHARE_FLAGS} />
        <div className="absolute bottom-[26px] left-3 z-[5] max-w-[320px] rounded-lg border border-borda bg-panel/90 px-3 py-2 text-xs">
          <div>
            <b>{incident.make_model || 'Drone'}</b>{' '}
            <span className="font-mono">{incident.drone_serial || ''}</span>
          </div>
          <div className="text-muted">Início: {fmt(incident.inicio)}</div>
          {live ? (
            <div>
              Ao vivo: {live.lat.toFixed(5)}, {live.lon.toFixed(5)} · alt{' '}
              {Math.round(live.alt_m ?? 0)} m
              {live.pilot?.lat && (
                <div className="text-warn">
                  📡 Piloto: {live.pilot.lat.toFixed(5)}, {live.pilot.lon.toFixed(5)}
                </div>
              )}
            </div>
          ) : (
            <div className="text-muted">
              Drone fora de alcance — exibindo última trilha registrada.
            </div>
          )}
        </div>
      </main>
    </div>
  )
}
