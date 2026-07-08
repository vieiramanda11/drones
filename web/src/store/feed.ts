// Feed de alertas/incidentes recentes (painel lateral do mapa ao vivo).
import { atom } from 'jotai'
import type { Seal, Severidade } from '@/types/api'

const MAX_FEED = 50

export interface FeedItem {
  key: string
  kind: 'incidente' | 'alerta'
  geofence?: string
  severidade?: Severidade
  drone_serial?: string | null
  autorizado?: Seal
  canais?: { canal: string; status: string }[]
  at: Date
}

export const feedAtom = atom<FeedItem[]>([])

export const pushFeedAtom = atom(null, (get, set, item: Omit<FeedItem, 'key'>) => {
  set(
    feedAtom,
    [{ ...item, key: `${Date.now()}-${Math.random()}` }, ...get(feedAtom)].slice(
      0,
      MAX_FEED,
    ),
  )
})

export const clearFeedAtom = atom(null, (_get, set) => {
  set(feedAtom, [])
})
