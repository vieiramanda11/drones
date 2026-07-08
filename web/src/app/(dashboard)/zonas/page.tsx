'use client'

// Zonas de alerta: lista + editor com desenho de polígono no mapa
// (clique para adicionar vértices, "Fechar polígono" para concluir).
import {
  BaseMapSwitcher,
  enabledBaseMaps,
  initialBaseMap,
} from '@components/map/BaseMapSwitcher'
import { Badge, Button, Card, Input, SEV_COLOR, Select } from '@designSystem/index'
import { useCreateGeofence, useDeleteGeofence, useGeofences } from '@hooks/useGeofences'
import { userAtom } from '@store/auth'
import { flagsAtom } from '@store/flags'
import { currentSiteAtom, siteIdAtom } from '@store/site'
import { apiFetch } from '@utils/api'
import {
  addZoneLayers,
  type BaseMapId,
  createMap,
  type GeoJSONSource,
  type MapLibreMap,
  setBaseMap,
} from '@utils/map'
import { useAtomValue } from 'jotai'
import { useEffect, useRef, useState } from 'react'
import type { Frz, Severidade } from '@/types/api'

export default function ZonesPage() {
  const site = useAtomValue(currentSiteAtom)
  const siteId = useAtomValue(siteIdAtom)
  const user = useAtomValue(userAtom)
  const canEdit = user != null && ['admin', 'operador'].includes(user.papel)

  const { data: geofences = [] } = useGeofences(siteId)
  const createGeofence = useCreateGeofence()
  const deleteGeofence = useDeleteGeofence()

  const [ready, setReady] = useState(false)
  const [drawing, setDrawing] = useState(false)
  const [vertices, setVertices] = useState<[number, number][]>([])
  const [form, setForm] = useState({
    nome: '',
    severidade: 'media' as Severidade,
    cooldown_s: '120',
    whitelist_passa: true,
  })
  const mapRef = useRef<MapLibreMap | null>(null)
  const containerRef = useRef<HTMLDivElement | null>(null)
  const frzRef = useRef<Frz[]>([])
  const drawingRef = useRef(false)
  drawingRef.current = drawing
  const flags = useAtomValue(flagsAtom)
  const [basemap, setBasemap] = useState<BaseMapId>(() =>
    initialBaseMap(enabledBaseMaps(flags)),
  )

  // Re-adiciona as camadas custom (zonas/FRZ + camada de desenho). Chamada no
  // 'load' inicial e na reposição após setStyle. Idempotente.
  function addCustomLayers(map: MapLibreMap) {
    addZoneLayers(map, [], frzRef.current)
    if (!map.getSource('draw')) {
      map.addSource('draw', {
        type: 'geojson',
        data: { type: 'FeatureCollection', features: [] },
      })
      map.addLayer({
        id: 'draw-line',
        type: 'line',
        source: 'draw',
        paint: { 'line-color': '#38bdf8', 'line-width': 2, 'line-dasharray': [2, 1] },
      })
      map.addLayer({
        id: 'draw-pts',
        type: 'circle',
        source: 'draw',
        paint: { 'circle-radius': 4, 'circle-color': '#38bdf8' },
      })
    }
  }

  useEffect(() => {
    if (!site || !containerRef.current || mapRef.current) return
    const map = createMap(containerRef.current, [site.lon, site.lat], 13, basemap)
    mapRef.current = map
    map.on('load', async () => {
      const frz = await apiFetch<{ frz: Frz[] }>('/api/frz')
      frzRef.current = frz.frz
      addCustomLayers(map)
      setReady(true)
    })
    map.on('click', (e) => {
      if (!drawingRef.current) return
      setVertices((v) => [...v, [e.lngLat.lng, e.lngLat.lat]])
    })
    return () => {
      map.remove()
      mapRef.current = null
      setReady(false)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [site?.id])

  // Troca de base map preservando camadas custom (ver comentário em page.tsx).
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

  // re-renderiza zonas salvas quando a lista muda (ou quando o mapa fica pronto)
  useEffect(() => {
    const map = mapRef.current
    if (!ready || !map) return
    const source = map.getSource('geofences') as GeoJSONSource | undefined
    source?.setData({
      type: 'FeatureCollection',
      features: geofences.map((g) => ({
        type: 'Feature' as const,
        properties: { cor: SEV_COLOR[g.severidade] ?? '#fbbf24' },
        geometry: g.geom,
      })),
    })
  }, [geofences, ready])

  // desenho em andamento
  useEffect(() => {
    const map = mapRef.current
    if (!map || !ready) return
    const source = map.getSource('draw') as GeoJSONSource | undefined
    source?.setData({
      type: 'FeatureCollection',
      features: vertices.length
        ? [
            {
              type: 'Feature' as const,
              properties: {},
              geometry: { type: 'LineString' as const, coordinates: vertices },
            },
            ...vertices.map((v) => ({
              type: 'Feature' as const,
              properties: {},
              geometry: { type: 'Point' as const, coordinates: v },
            })),
          ]
        : [],
    })
  }, [vertices, ready])

  async function save() {
    if (vertices.length < 3 || !form.nome || !siteId) return
    await createGeofence.mutateAsync({
      site_id: siteId,
      nome: form.nome,
      severidade: form.severidade,
      regras: {
        canais: ['whatsapp', 'email', 'link_publico'],
        cooldown_s: Number(form.cooldown_s),
        whitelist_passa: form.whitelist_passa,
      },
      geom: { type: 'Polygon', coordinates: [[...vertices, vertices[0]]] },
    })
    setDrawing(false)
    setVertices([])
    setForm({ ...form, nome: '' })
  }

  return (
    <div className="absolute inset-0">
      <div ref={containerRef} className="h-full w-full" />
      <BaseMapSwitcher value={basemap} onChange={setBasemap} />
      <aside className="absolute top-3 right-3 z-[5] max-h-[calc(100%-24px)] w-[340px] overflow-auto rounded-[10px] border border-borda bg-panel/95 p-3">
        <h3 className="mb-2 text-muted text-xs uppercase">
          Zonas de alerta ({geofences.length})
        </h3>
        {geofences.map((g) => (
          <div
            key={g.id}
            className="mb-2 rounded-lg border border-borda bg-panel-2 px-2.5 py-2"
          >
            <div className="font-semibold text-[13px]">{g.nome}</div>
            <Badge variant={g.severidade}>{g.severidade}</Badge>
            <span className="text-muted text-xs">
              {' '}
              · cooldown {g.regras?.cooldown_s ?? 120}s
            </span>
            {canEdit && (
              <Button
                variant="ghost"
                size="sm"
                className="float-right"
                onClick={() => deleteGeofence.mutate(g.id)}
              >
                remover
              </Button>
            )}
          </div>
        ))}
        {canEdit && !drawing && (
          <Button
            fullWidth
            className="mt-2"
            onClick={() => {
              setDrawing(true)
              setVertices([])
            }}
          >
            + Nova zona (desenhar no mapa)
          </Button>
        )}
        {drawing && (
          <Card className="mt-2">
            <p className="text-muted">
              Clique no mapa para adicionar vértices ({vertices.length}).
            </p>
            <Input
              label="Nome"
              value={form.nome}
              onChange={(e) => setForm({ ...form, nome: e.target.value })}
              placeholder="ex.: Heliponto"
            />
            <Select
              label="Severidade"
              value={form.severidade}
              onChange={(e) =>
                setForm({ ...form, severidade: e.target.value as Severidade })
              }
            >
              <option>baixa</option>
              <option>media</option>
              <option>alta</option>
              <option>critica</option>
            </Select>
            <Input
              label="Cooldown entre alertas (s)"
              type="number"
              value={form.cooldown_s}
              onChange={(e) => setForm({ ...form, cooldown_s: e.target.value })}
            />
            <label className="mt-2.5 flex items-center gap-2 text-muted text-xs">
              <input
                type="checkbox"
                className="w-auto accent-(--color-accent)"
                checked={form.whitelist_passa}
                onChange={(e) =>
                  setForm({ ...form, whitelist_passa: e.target.checked })
                }
              />
              Drone da whitelist passa sem alarme
            </label>
            <div className="mt-3 flex gap-2">
              <Button onClick={save} disabled={vertices.length < 3 || !form.nome}>
                Fechar polígono e salvar
              </Button>
              <Button
                variant="ghost"
                onClick={() => {
                  setDrawing(false)
                  setVertices([])
                }}
              >
                Cancelar
              </Button>
            </div>
          </Card>
        )}
      </aside>
    </div>
  )
}
