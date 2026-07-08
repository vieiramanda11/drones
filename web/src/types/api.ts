// Tipos do domínio Sentinela (espelham as respostas da API).
import type { Polygon } from 'geojson'

export type Seal = 'autorizado' | 'nao_autorizado' | 'desconhecido'
export type Metodo = 'gps' | 'triangulacao' | 'radar' | 'remote_id'
export type FonteSelo = 'watchlist' | 'brutm' | 'sarpas' | 'frz'
export type Severidade = 'baixa' | 'media' | 'alta' | 'critica'
export type Papel = 'admin' | 'operador' | 'leitor'
export type IncidentStatus = 'aberto' | 'reconhecido' | 'encerrado'

export interface SessionUser {
  id?: string
  nome: string
  email?: string
  papel: Papel
}

export interface Site {
  id: string
  nome?: string
  lat: number
  lon: number
}

export interface PilotPosition {
  lat: number
  lon: number
}

export interface Track {
  id: string
  serial?: string | null
  make_model?: string | null
  lat: number
  lon: number
  alt_m?: number | null
  speed_mps?: number | null
  heading_deg?: number | null
  autorizado: Seal
  frz?: string | null
  pilot?: PilotPosition | null
  metodo?: Metodo | null
  fonte_selo?: FonteSelo | null
  precisao_m?: number | null
  ts?: string
}

export interface TrackWithTrail extends Track {
  trail: [number, number][]
}

export interface GeofenceRegras {
  canais?: string[]
  cooldown_s?: number
  whitelist_passa?: boolean
}

export interface Geofence {
  id: string
  site_id: string
  nome: string
  severidade: Severidade
  regras?: GeofenceRegras | null
  geom: Polygon
}

export interface Frz {
  id?: string
  nome: string
  categoria?: string
  fonte?: string
  geom: Polygon
}

export interface Incident {
  id: string
  inicio: string
  fim?: string | null
  geofence_nome: string
  site_nome?: string
  drone_serial?: string | null
  make_model?: string | null
  autorizado: Seal
  severidade_max: Severidade
  status: IncidentStatus
  n_alertas?: number
}

export interface IncidentPoint {
  ts: string
  lat: number
  lon: number
  alt_m?: number | null
  pilot_lat?: number | null
  pilot_lon?: number | null
}

export interface IncidentAlert {
  canal: string
  destino?: string | null
  status_entrega: string
  enviado_em?: string | null
}

export interface IncidentReport {
  id: string
  gerado_em: string
  sha256: string
}

export interface IncidentDetailData {
  incident: Incident
  alerts: IncidentAlert[]
  reports: IncidentReport[]
  sisant?: SisantRegistro | null
}

export interface WatchlistItem {
  id: string
  tipo: 'white' | 'black'
  drone_serial: string
  nota?: string | null
  autor?: string | null
  criado_em: string
}

export interface Sensor {
  id: string
  nome: string
  tipo: string
  modelo?: string | null
  source?: string | null
  status: 'online' | 'offline'
  ultima_leitura?: string | null
}

export interface AppUser {
  id: string
  nome: string
  email: string
  papel: Papel
  criado_em: string
}

export interface ShareIncident extends Incident {
  site_lat: number
  site_lon: number
}

export interface ShareData {
  incident: ShareIncident
  points: IncidentPoint[]
  live?: Track | null
}

// Analytics (GET /api/analytics/summary)
export interface AnalyticsSummary {
  voos_por_dia: { dia: string; total: number; nao_autorizados: number }[]
  horas_pico: { hora: number; total: number }[]
  zonas: { nome: string; violacoes: number }[]
  reincidentes: { drone_serial: string; voos: number; ultimo: string }[]
  altitude: { media_m: number | null; max_m: number | null }
  metodo: { metodo: string; total: number }[]
}

// Webhooks (GET/POST/DELETE /api/webhooks)
export interface Webhook {
  id: string
  url: string
  eventos?: string[] | null
  secret?: string | null // truncado na listagem; completo só na criação
  ativo?: boolean
  criado_em?: string
}

export interface CreateWebhookInput {
  url: string
  eventos?: string[]
}

// Autorizações SARPAS (GET/POST/DELETE /api/sarpas)
export interface SarpasAuth {
  id: string
  drone_serial: string
  descricao?: string | null
  codigo_sarpas?: string | null
  centro_lat: number
  centro_lon: number
  raio_m?: number | null
  inicio: string
  fim: string
}

export interface CreateSarpasInput {
  drone_serial: string
  descricao?: string
  codigo_sarpas?: string
  centro_lat: number
  centro_lon: number
  raio_m?: number
  inicio: string
  fim: string
}

// Busca nacional por serial (GET /api/network/search)
export interface NetworkOccurrence {
  quando: string
  autorizado: Seal
  metodo?: string | null
  site: string
}

export interface NetworkSearchResult {
  total_voos: number
  sites_distintos: number
  primeiro: string | null
  ultimo: string | null
  nao_autorizados: number
  ocorrencias: NetworkOccurrence[]
}

// Tráfego tripulado ADS-B (eventos 'adsb' / 'adsb_end')
export interface AdsbAircraft {
  icao24: string
  callsign?: string | null
  tipo?: string | null
  lat: number
  lon: number
  alt_m?: number | null
  speed_mps?: number | null
  heading_deg?: number | null
  ts?: string
}

// Eventos do socket.io
export interface TrackEvent {
  site_id: string
  track: Track
}

export interface TrackEndEvent {
  track_id: string
}

export interface IncidentOpenEvent {
  geofence: string
  severidade: Severidade
  drone_serial?: string | null
  autorizado?: Seal
}

export interface AlertEvent {
  geofence: string
  canais: { canal: string; status: string }[]
}

export interface AdsbEvent {
  site_id: string
  aircraft: AdsbAircraft
}

export interface AdsbEndEvent {
  site_id: string
  icao24: string
}

// Feature flags (GET /api/flags, PUT /api/flags/:chave)
export interface Flags {
  map_dark: boolean
  map_satellite: boolean
  map_provider_maptiler: boolean
  adsb_traffic: boolean
  sisant_enrichment: boolean
}

export type FlagKey = keyof Flags

// Sincronização DECEA (GET /api/decea/status, POST /api/decea/sync)
export interface DeceaSync {
  tipo: string
  fonte: string
  itens: number
  status: string
  detalhe?: string | null
  ts: string
}

export interface DeceaStatus {
  ultimas_syncs: DeceaSync[]
  frz_total: number
  frz_temporarias: number
  notam_ativos: number
}

// NOTAMs (GET /api/decea/notams)
export interface Notam {
  notam_id: string
  nome: string
  categoria?: string | null
  inicio: string
  fim: string
  ativo: boolean
}

// Destinatários de alerta (GET/POST/PATCH/DELETE /api/notifications/targets)
export type NotifCanal = 'whatsapp' | 'email'

export interface NotifTarget {
  id: string
  canal: NotifCanal
  destino: string
  nome?: string | null
  ativo: boolean
  criado_em: string
}

export interface CreateNotifTargetInput {
  canal: NotifCanal
  destino: string
  nome?: string
  ativo?: boolean
}

// Registro SISANT (ANAC) — GET /api/sisant/lookup e campo `sisant` do incidente
export interface SisantRegistro {
  operador: string
  cpf_cnpj_masc: string
  fabricante: string
  modelo: string
  tipo_uso: string
  ramo_atividade: string
  validade: string
  codigo_aeronave: string
}
