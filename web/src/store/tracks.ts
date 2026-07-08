// Trilhas ativas recebidas via socket.io (track_id -> estado + trilha).
import { atom } from 'jotai'
import type { Track, TrackWithTrail } from '@/types/api'

const MAX_TRAIL = 400

export const tracksAtom = atom<Record<string, TrackWithTrail>>({})

export const upsertTrackAtom = atom(null, (get, set, t: Track) => {
  const tracks = get(tracksAtom)
  const prev = tracks[t.id]
  const trail: [number, number][] = prev
    ? [...prev.trail, [t.lon, t.lat] as [number, number]].slice(-MAX_TRAIL)
    : [[t.lon, t.lat]]
  set(tracksAtom, { ...tracks, [t.id]: { ...t, trail } })
})

export const removeTrackAtom = atom(null, (get, set, id: string) => {
  const { [id]: _removed, ...rest } = get(tracksAtom)
  set(tracksAtom, rest)
})

export const seedTracksAtom = atom(null, (_get, set, list: Track[]) => {
  const tracks: Record<string, TrackWithTrail> = {}
  for (const t of list) tracks[t.id] = { ...t, trail: [[t.lon, t.lat]] }
  set(tracksAtom, tracks)
})

export const clearTracksAtom = atom(null, (_get, set) => {
  set(tracksAtom, {})
})
