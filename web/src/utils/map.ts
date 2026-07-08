// Helpers de mapa compartilhados (MapLibre + tiles OSM raster, sem licença por carga).
import { FRZ_COLOR, SEAL_COLOR, SEV_COLOR } from '@designSystem/tokens/colors'
import maplibregl, {
  type GeoJSONSource,
  type Map as MapLibreMap,
  type Marker,
  type StyleSpecification,
} from 'maplibre-gl'
import type { Frz, Geofence, Seal } from '@/types/api'

// ---------------------------------------------------------------- Base maps
// Catálogo de mapas base, todos utilizáveis sem chave (exceto os maptiler_*,
// que exigem NEXT_PUBLIC_MAPTILER_KEY). Cada raster vira um StyleSpecification
// completo; os vetoriais do MapTiler são apenas URLs de style.json.
export type BaseMapId =
  | 'ruas'
  | 'escuro'
  | 'satelite'
  | 'maptiler_escuro'
  | 'maptiler_satelite'

export const MAPTILER_KEY = process.env.NEXT_PUBLIC_MAPTILER_KEY ?? ''

function rasterStyle(
  id: string,
  tiles: string[],
  attribution: string,
): StyleSpecification {
  return {
    version: 8,
    sources: {
      [id]: { type: 'raster', tiles, tileSize: 256, attribution },
    },
    layers: [{ id, type: 'raster', source: id }],
  }
}

// Estilo padrão histórico (OSM raster) — mantido para compatibilidade.
export const BASE_STYLE: StyleSpecification = rasterStyle(
  'osm',
  ['https://tile.openstreetmap.org/{z}/{x}/{y}.png'],
  '© OpenStreetMap contributors',
)

// Metadados dos base maps (rótulo para a UI).
export const BASE_MAPS: { id: BaseMapId; label: string; needsKey?: boolean }[] = [
  { id: 'ruas', label: 'Ruas' },
  { id: 'escuro', label: 'Escuro' },
  { id: 'satelite', label: 'Satélite' },
  { id: 'maptiler_escuro', label: 'MapTiler escuro', needsKey: true },
  { id: 'maptiler_satelite', label: 'MapTiler satélite', needsKey: true },
]

export const DEFAULT_BASEMAP: BaseMapId = 'escuro'

// Devolve o style spec (raster) ou a URL do style (maptiler vetorial).
export function mapStyleFor(baseId: BaseMapId): StyleSpecification | string {
  switch (baseId) {
    case 'escuro':
      return rasterStyle(
        'carto-dark',
        [
          'https://a.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}.png',
          'https://b.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}.png',
          'https://c.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}.png',
        ],
        '© OpenStreetMap © CARTO',
      )
    case 'satelite':
      // Esri World Imagery usa a ordem {z}/{y}/{x} (linha antes da coluna).
      return rasterStyle(
        'esri-imagery',
        [
          'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
        ],
        '© Esri',
      )
    case 'maptiler_escuro':
      return `https://api.maptiler.com/maps/streets-v2-dark/style.json?key=${MAPTILER_KEY}`
    case 'maptiler_satelite':
      return `https://api.maptiler.com/maps/satellite/style.json?key=${MAPTILER_KEY}`
    default:
      return BASE_STYLE
  }
}

export function createMap(
  container: HTMLElement,
  center: [number, number],
  zoom = 13,
  baseId: BaseMapId = 'ruas',
): MapLibreMap {
  return new maplibregl.Map({
    container,
    style: mapStyleFor(baseId),
    center,
    zoom,
    attributionControl: { compact: true },
  })
}

// Troca o base map de um mapa já criado. As camadas/sources custom
// (geofences, frz, trails, etc.) somem quando o MapLibre carrega um novo
// style, então repomos tudo via `restore` após o 'styledata' subsequente.
// `restore` deve re-adicionar sources+layers idempotentemente (ver os
// callers, que checam getSource antes de adicionar).
export function setBaseMap(
  map: MapLibreMap,
  baseId: BaseMapId,
  restore: () => void,
) {
  const onStyle = () => {
    map.off('styledata', onStyle)
    restore()
  }
  map.on('styledata', onStyle)
  map.setStyle(mapStyleFor(baseId))
}

// Camadas de zonas do tenant + FRZs embutidas (chamar após 'load').
// Idempotente: se as sources já existem (ex.: reposição após setStyle),
// retorna sem re-adicionar.
export function addZoneLayers(map: MapLibreMap, geofences: Geofence[], frz: Frz[]) {
  if (map.getSource('geofences')) return
  map.addSource('geofences', {
    type: 'geojson',
    data: {
      type: 'FeatureCollection',
      features: geofences.map((g) => ({
        type: 'Feature' as const,
        properties: {
          nome: g.nome,
          severidade: g.severidade,
          cor: SEV_COLOR[g.severidade] ?? '#fbbf24',
        },
        geometry: g.geom,
      })),
    },
  })
  map.addLayer({
    id: 'geofences-fill',
    type: 'fill',
    source: 'geofences',
    paint: { 'fill-color': ['get', 'cor'], 'fill-opacity': 0.12 },
  })
  map.addLayer({
    id: 'geofences-line',
    type: 'line',
    source: 'geofences',
    paint: { 'line-color': ['get', 'cor'], 'line-width': 2 },
  })

  map.addSource('frz', {
    type: 'geojson',
    data: {
      type: 'FeatureCollection',
      features: (frz ?? []).map((z) => ({
        type: 'Feature' as const,
        properties: { nome: z.nome, categoria: z.categoria },
        geometry: z.geom,
      })),
    },
  })
  map.addLayer({
    id: 'frz-fill',
    type: 'fill',
    source: 'frz',
    paint: { 'fill-color': FRZ_COLOR, 'fill-opacity': 0.06 },
  })
  map.addLayer({
    id: 'frz-line',
    type: 'line',
    source: 'frz',
    paint: { 'line-color': FRZ_COLOR, 'line-width': 1.5, 'line-dasharray': [3, 2] },
  })
}

export function droneMarkerEl(seal: Seal, heading = 0): HTMLDivElement {
  const el = document.createElement('div')
  el.className = 'drone-marker'
  const cor = SEAL_COLOR[seal] ?? '#fbbf24'
  el.innerHTML = `
    <svg viewBox="0 0 26 26" style="transform: rotate(${heading}deg)">
      <circle cx="13" cy="13" r="11" fill="${cor}" fill-opacity="0.25"/>
      <path d="M13 3 L18 18 L13 14.5 L8 18 Z" fill="${cor}"/>
    </svg>`
  return el
}

// Marcador de tráfego tripulado (ADS-B): emoji rotacionado pelo heading.
// O ✈ dos emojis aponta ~45° (nordeste), então compensamos com -45°.
export function aircraftMarkerEl(
  tipo?: string | null,
  heading = 0,
  title = '',
): HTMLDivElement {
  const el = document.createElement('div')
  el.className = 'aircraft-marker'
  const heli = /heli|rotor|h60|ec\d/i.test(tipo ?? '')
  const span = document.createElement('span')
  span.textContent = heli ? '🚁' : '✈'
  span.style.transform = `rotate(${heli ? heading : heading - 45}deg)`
  el.appendChild(span)
  el.title = title
  return el
}

export function updateAircraftMarkerEl(
  el: HTMLElement,
  tipo: string | null | undefined,
  heading = 0,
  title = '',
) {
  const span = el.querySelector('span')
  const heli = /heli|rotor|h60|ec\d/i.test(tipo ?? '')
  if (span) span.style.transform = `rotate(${heli ? heading : heading - 45}deg)`
  el.title = title
}

// Camada do círculo de precisão (trilhas trianguladas): raio visual ≈ precisao_m.
// circle-radius é em px; convertemos metro→px por zoom (interp. exponencial base 2)
// a partir de r0 = precisao_m / (metros-por-pixel no zoom 0 naquela latitude).
export function addPrecisionLayer(map: MapLibreMap) {
  if (map.getSource('precision')) return
  map.addSource('precision', {
    type: 'geojson',
    data: { type: 'FeatureCollection', features: [] },
  })
  map.addLayer({
    id: 'precision',
    type: 'circle',
    source: 'precision',
    paint: {
      'circle-radius': [
        'interpolate',
        ['exponential', 2],
        ['zoom'],
        0,
        ['get', 'r0'],
        24,
        ['*', ['get', 'r0'], 2 ** 24],
      ],
      'circle-color': ['get', 'cor'],
      'circle-opacity': 0.08,
      'circle-stroke-color': ['get', 'cor'],
      'circle-stroke-width': 1.5,
      'circle-stroke-opacity': 0.55,
    },
  })
}

// Raio equivalente em px no zoom 0 (base da interpolação acima).
export function precisionR0(precisaoM: number, lat: number): number {
  return precisaoM / (156543.03392 * Math.cos((lat * Math.PI) / 180))
}

export function pilotMarkerEl(): HTMLDivElement {
  const el = document.createElement('div')
  el.className = 'pilot-marker'
  el.textContent = '📡'
  el.title = 'Posição estimada do piloto'
  return el
}

export { maplibregl }
export type { GeoJSONSource, MapLibreMap, Marker }
