import { atom } from 'jotai'
import type { Site } from '@/types/api'

export const sitesAtom = atom<Site[]>([])
export const siteIdAtom = atom<string | null>(null)

export const currentSiteAtom = atom((get) => {
  const siteId = get(siteIdAtom)
  return get(sitesAtom).find((s) => s.id === siteId) ?? null
})
