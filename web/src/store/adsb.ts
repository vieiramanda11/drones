// Tráfego tripulado ADS-B recebido via socket.io (icao24 -> aeronave).
// Sem TTL local: o pipeline emite 'adsb_end' quando a aeronave sai de cena.
import { atom } from 'jotai'
import type { AdsbAircraft } from '@/types/api'

export const adsbAtom = atom<Record<string, AdsbAircraft>>({})

export const upsertAircraftAtom = atom(null, (get, set, a: AdsbAircraft) => {
  set(adsbAtom, { ...get(adsbAtom), [a.icao24]: a })
})

export const removeAircraftAtom = atom(null, (get, set, icao24: string) => {
  const { [icao24]: _removed, ...rest } = get(adsbAtom)
  set(adsbAtom, rest)
})

export const clearAdsbAtom = atom(null, (_get, set) => {
  set(adsbAtom, {})
})
