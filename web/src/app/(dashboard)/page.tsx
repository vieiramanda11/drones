'use client'

// "Um mapa vivo do seu céu": trilhas em tempo real via WebSocket, zonas do
// tenant, FRZs embutidas, posição do piloto, tráfego tripulado (ADS-B),
// círculos de precisão de triangulação e feed de alertas.
import {
  BaseMapSwitcher,
  enabledBaseMaps,
  initialBaseMap,
} from '@components/map/BaseMapSwitcher'
import { Badge, FRZ_COLOR, SEAL_COLOR, SEAL_LABEL } from '@designSystem/index'
import { adsbAtom } from '@store/adsb'
import { feedAtom } from '@store/feed'
import { flagsAtom } from '@store/flags'
import { currentSiteAtom, siteIdAtom } from '@store/site'
import { tracksAtom } from '@store/tracks'
import { apiFetch } from '@utils/api'
import {
  addPrecisionLayer,
  addZoneLayers,
  aircraftMarkerEl,
  type BaseMapId,
  createMap,
  droneMarkerEl,
  type GeoJSONSource,
  maplibregl,
  type MapLibreMap,
  type Marker,
  pilotMarkerEl,
  precisionR0,
  setBaseMap,
  updateAircraftMarkerEl,
} from '@utils/map'
import { useAtomValue } from 'jotai'
import { useEffect, useRef, useState } from 'react'
import type { AdsbAircraft, Frz, Geofence, Seal } from '@/types/api'

function aircraftTitle(a: AdsbAircraft): string {
  return `${a.callsign?.trim() || a.icao24} · ${Math.round(a.alt_m ?? 0)} m`
}

type MarkerPair = {
  drone: Marker
  pilot: Marker | null
  seal: Seal
}

export default function LiveMapPage() {
  const tracks = useAtomValue(tracksAtom)
  const aircraft = useAtomValue(adsbAtom)
  const feed = useAtomValue(feedAtom)
  const site = useAtomValue(currentSiteAtom)
  const siteId = useAtomValue(siteIdAtom)
  const mapRef = useRef<MapLibreMap | null>(null)
  const containerRef = useRef<HTMLDivElement | null>(null)
  const markersRef = useRef<Record<string, MarkerPair>>({})
  const aircraftMarkersRef = useRef<Record<string, Marker>>({})
  const zonesRef = useRef<{ geofences: Geofence[]; frz: Frz[] }>({
    geofences: [],
    frz: [],
  })
  const [ready, setReady] = useState(false)
  const flags = useAtomValue(flagsAtom)
  const [basemap, setBasemap] = useState<BaseMapId>(() =>
    initialBaseMap(enabledBaseMaps(flags)),
  )

  // Re-adiciona todas as sources/layers custom (geofences, frz, precisão,
  // trilhas). Idempotente — usada tanto no 'load' inicial quanto na reposição
  // após setStyle (que apaga tudo que não pertence ao style base).
  function addCustomLayers(map: MapLibreMap) {
    addZoneLayers(map, zonesRef.current.geofences, zonesRef.current.frz)
    addPrecisionLayer(map)
    if (!map.getSource('trails')) {
      map.addSource('trails', {
        type: 'geojson',
        data: { type: 'FeatureCollection', features: [] },
      })
      map.addLayer({
        id: 'trails',
        type: 'line',
        source: 'trails',
        paint: { 'line-color': ['get', 'cor'], 'line-width': 2, 'line-opacity': 0.8 },
      })
    }
  }

  useEffect(() => {
    if (!site || !containerRef.current || mapRef.current) return
    const map = createMap(containerRef.current, [site.lon, site.lat], 13, basemap)
    mapRef.current = map
    map.on('load', async () => {
      const [gf, frz] = await Promise.all([
        apiFetch<{ geofences: Geofence[] }>('/api/geofences'),
        apiFetch<{ frz: Frz[] }>('/api/frz'),
      ])
      zonesRef.current = {
        geofences: gf.geofences.filter((g) => g.site_id === siteId),
        frz: frz.frz,
      }
      addCustomLayers(map)
      setReady(true)
    })
    return () => {
      map.remove()
      mapRef.current = null
      markersRef.current = {}
      aircraftMarkersRef.current = {}
      setReady(false)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [site?.id])

  // Troca o base map preservando as camadas custom. Ao chamar setStyle o
  // MapLibre descarta sources/layers que não são do style base; o setBaseMap
  // as repõe no 'styledata' seguinte. Marcadores (DOM) sobrevivem ao setStyle.
  // Bump em ready força os efeitos de sincronismo a repovoarem as sources.
  useEffect(() => {
    const map = mapRef.current
    if (!map || !ready) return
    setReady(false)
    setBaseMap(map, basemap, () => {
      addCustomLayers(map)
      setReady(true)
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [basemap])

  // sincroniza marcadores + trilhas com o estado
  useEffect(() => {
    const map = mapRef.current
    if (!map || !ready) return

    const trailsSource = map.getSource('trails') as GeoJSONSource | undefined
    trailsSource?.setData({
      type: 'FeatureCollection',
      features: Object.values(tracks).map((t) => ({
        type: 'Feature' as const,
        properties: { cor: SEAL_COLOR[t.autorizado] ?? '#fbbf24' },
        geometry: { type: 'LineString' as const, coordinates: t.trail },
      })),
    })

    // círculo de precisão para posições trianguladas (raio visual ≈ precisao_m)
    const precisionSource = map.getSource('precision') as GeoJSONSource | undefined
    precisionSource?.setData({
      type: 'FeatureCollection',
      features: Object.values(tracks)
        .filter((t) => t.metodo === 'triangulacao' && (t.precisao_m ?? 0) > 0)
        .map((t) => ({
          type: 'Feature' as const,
          properties: {
            r0: precisionR0(t.precisao_m ?? 0, t.lat),
            cor: SEAL_COLOR[t.autorizado] ?? '#fbbf24',
          },
          geometry: { type: 'Point' as const, coordinates: [t.lon, t.lat] },
        })),
    })

    const seen = new Set<string>()
    for (const t of Object.values(tracks)) {
      seen.add(t.id)
      let m = markersRef.current[t.id]
      if (!m) {
        m = {
          drone: new maplibregl.Marker({
            element: droneMarkerEl(t.autorizado, t.heading_deg ?? 0),
          }),
          pilot: null,
          seal: t.autorizado,
        }
        m.drone.setLngLat([t.lon, t.lat]).addTo(map)
        markersRef.current[t.id] = m
      }
      m.drone.setLngLat([t.lon, t.lat])
      const svg = m.drone.getElement().querySelector('svg')
      if (svg) svg.style.transform = `rotate(${t.heading_deg ?? 0}deg)`
      if (m.seal !== t.autorizado) {
        m.drone
          .getElement()
          .replaceChildren(...droneMarkerEl(t.autorizado, t.heading_deg ?? 0).children)
        m.seal = t.autorizado
      }
      if (t.pilot?.lat && !m.pilot) {
        m.pilot = new maplibregl.Marker({ element: pilotMarkerEl() })
          .setLngLat([t.pilot.lon, t.pilot.lat])
          .addTo(map)
      }
    }
    for (const [id, m] of Object.entries(markersRef.current)) {
      if (!seen.has(id)) {
        m.drone.remove()
        m.pilot?.remove()
        delete markersRef.current[id]
      }
    }
  }, [tracks, ready])

  // sincroniza marcadores de tráfego tripulado (ADS-B) com o estado
  useEffect(() => {
    const map = mapRef.current
    if (!map || !ready) return

    const seen = new Set<string>()
    for (const a of Object.values(aircraft)) {
      seen.add(a.icao24)
      let m = aircraftMarkersRef.current[a.icao24]
      if (!m) {
        m = new maplibregl.Marker({
          element: aircraftMarkerEl(a.tipo, a.heading_deg ?? 0, aircraftTitle(a)),
        })
        m.setLngLat([a.lon, a.lat]).addTo(map)
        aircraftMarkersRef.current[a.icao24] = m
      }
      m.setLngLat([a.lon, a.lat])
      updateAircraftMarkerEl(m.getElement(), a.tipo, a.heading_deg ?? 0, aircraftTitle(a))
    }
    for (const [icao24, m] of Object.entries(aircraftMarkersRef.current)) {
      if (!seen.has(icao24)) {
        m.remove()
        delete aircraftMarkersRef.current[icao24]
      }
    }
  }, [aircraft, ready])

  const active = Object.values(tracks)

  return (
    <div className="absolute inset-0">
      <div ref={containerRef} className="h-full w-full" />
      <BaseMapSwitcher value={basemap} onChange={setBasemap} />
      <div className="absolute bottom-[26px] left-3 z-[5] rounded-lg border border-borda bg-panel/90 px-3 py-2 text-xs">
        <div>
          <span
            className="mr-1.5 inline-block size-2.5 rounded-full"
            style={{ background: SEAL_COLOR.autorizado }}
          />
          Autorizado
        </div>
        <div>
          <span
            className="mr-1.5 inline-block size-2.5 rounded-full"
            style={{ background: SEAL_COLOR.desconhecido }}
          />
          Desconhecido
        </div>
        <div>
          <span
            className="mr-1.5 inline-block size-2.5 rounded-full"
            style={{ background: SEAL_COLOR.nao_autorizado }}
          />
          Não autorizado
        </div>
        <div>
          <span
            className="mr-1.5 inline-block size-2.5 rounded-full"
            style={{ background: SEAL_COLOR.autorizado }}
          />
          Drone autorizado (BR-UTM)
        </div>
        <div>
          <span
            className="mr-1.5 inline-block size-2.5 rounded-full"
            style={{ background: FRZ_COLOR }}
          />
          FRZ (ICA 100-40)
        </div>
        <div>
          <span className="mr-1.5 inline-block w-2.5 text-center">✈</span>
          Tráfego tripulado (ADS-B)
        </div>
      </div>
      <aside className="absolute top-3 right-3 z-[5] max-h-[calc(100%-24px)] w-[300px] overflow-auto rounded-[10px] border border-borda bg-panel/95 p-3">
        <h3 className="mb-2 text-muted text-xs uppercase">
          Trilhas ativas ({active.length})
        </h3>
        {active.length === 0 && (
          <p className="text-muted">Céu limpo — nenhum drone detectado.</p>
        )}
        {active.map((t) => (
          <button
            key={t.id}
            type="button"
            className="mb-2 block w-full cursor-pointer rounded-lg border border-borda bg-panel-2 px-2.5 py-2 text-left"
            onClick={() =>
              mapRef.current?.flyTo({ center: [t.lon, t.lat], zoom: 15 })
            }
          >
            <div className="font-semibold text-[13px]">
              {t.serial || `trilha ${t.id.slice(0, 8)}`}
            </div>
            <div className="text-muted text-xs">
              {t.make_model || 'modelo desconhecido'}
            </div>
            <div className="text-muted text-xs">
              alt {Math.round(t.alt_m ?? 0)} m · {Math.round((t.speed_mps ?? 0) * 3.6)}{' '}
              km/h
              {t.pilot?.lat ? ' · piloto localizado' : ''}
            </div>
            <div className="flex flex-wrap gap-1">
              <Badge variant={t.autorizado}>{SEAL_LABEL[t.autorizado]}</Badge>
              {t.metodo === 'triangulacao' && (
                <Badge variant="neutro">
                  triangulada ±{Math.round(t.precisao_m ?? 0)}m
                </Badge>
              )}
              {t.metodo === 'radar' && <Badge variant="neutro">radar</Badge>}
              {t.metodo === 'remote_id' && <Badge variant="neutro">BR-UTM</Badge>}
            </div>
            {t.fonte_selo === 'brutm' && (
              <div className="text-xs" style={{ color: SEAL_COLOR.autorizado }}>
                ✓ autorizado via BR-UTM
              </div>
            )}
            {t.fonte_selo === 'sarpas' && (
              <div className="text-xs" style={{ color: SEAL_COLOR.autorizado }}>
                ✓ SARPAS
              </div>
            )}
            {t.frz && <div className="text-danger text-xs">⚠ {t.frz}</div>}
          </button>
        ))}
        <h3 className="mt-4 mb-2 text-muted text-xs uppercase">Alertas recentes</h3>
        {feed.length === 0 && <p className="text-muted">Sem alertas nesta sessão.</p>}
        {feed.slice(0, 12).map((f) => (
          <div
            key={f.key}
            className="mb-1.5 rounded-r-md border-danger border-l-[3px] bg-panel-2 px-2.5 py-1.5 text-xs"
          >
            <div>
              {f.kind === 'incidente' ? (
                <>
                  Incidente em <b>{f.geofence}</b> — {f.drone_serial || 'drone'} (
                  {f.severidade})
                </>
              ) : (
                <>
                  Alerta enviado: <b>{f.geofence}</b> ·{' '}
                  {(f.canais ?? []).map((c) => `${c.canal}:${c.status}`).join(' ')}
                </>
              )}
            </div>
            <div className="text-muted">{f.at.toLocaleTimeString('pt-BR')}</div>
          </div>
        ))}
      </aside>
    </div>
  )
}
