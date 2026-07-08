'use client'

// Layout autenticado: topbar + navegação + conexão WebSocket compartilhada.
import { useFlags } from '@hooks/useFlags'
import { useSites } from '@hooks/useSites'
import {
  clearAdsbAtom,
  removeAircraftAtom,
  upsertAircraftAtom,
} from '@store/adsb'
import { userAtom } from '@store/auth'
import { flagsAtom } from '@store/flags'
import { clearFeedAtom, pushFeedAtom } from '@store/feed'
import { siteIdAtom, sitesAtom } from '@store/site'
import {
  clearTracksAtom,
  removeTrackAtom,
  seedTracksAtom,
  upsertTrackAtom,
} from '@store/tracks'
import { apiFetch, clearSession, getToken } from '@utils/api'
import { connectSocket } from '@utils/socket'
import { useAtomValue, useSetAtom } from 'jotai'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { type ReactNode, useEffect } from 'react'
import clsx from 'clsx'
import type {
  AdsbEndEvent,
  AdsbEvent,
  AlertEvent,
  IncidentOpenEvent,
  Track,
  TrackEndEvent,
  TrackEvent,
} from '@/types/api'

const NAV_LINKS = [
  { href: '/', label: 'Mapa ao vivo' },
  { href: '/incidentes', label: 'Incidentes' },
  { href: '/zonas', label: 'Zonas' },
  { href: '/watchlist', label: 'Watchlist' },
  { href: '/sensores', label: 'Sensores' },
  { href: '/analytics', label: 'Analytics' },
  { href: '/rede', label: 'Rede' },
]

export function Shell({ children }: { children: ReactNode }) {
  const router = useRouter()
  const pathname = usePathname()
  const user = useAtomValue(userAtom)
  const setUser = useSetAtom(userAtom)
  const setSites = useSetAtom(sitesAtom)
  const siteId = useAtomValue(siteIdAtom)
  const setSiteId = useSetAtom(siteIdAtom)
  const upsertTrack = useSetAtom(upsertTrackAtom)
  const removeTrack = useSetAtom(removeTrackAtom)
  const seedTracks = useSetAtom(seedTracksAtom)
  const clearTracks = useSetAtom(clearTracksAtom)
  const pushFeed = useSetAtom(pushFeedAtom)
  const clearFeed = useSetAtom(clearFeedAtom)
  const upsertAircraft = useSetAtom(upsertAircraftAtom)
  const removeAircraft = useSetAtom(removeAircraftAtom)
  const clearAdsb = useSetAtom(clearAdsbAtom)
  const setFlags = useSetAtom(flagsAtom)

  const { data: sites } = useSites()
  const { data: flags } = useFlags()

  useEffect(() => {
    if (!sites) return
    setSites(sites)
    setSiteId((current) => current ?? sites[0]?.id ?? null)
  }, [sites, setSites, setSiteId])

  // Alimenta o flagsAtom para o BaseMapSwitcher e demais telas consultarem
  // sem refetch.
  useEffect(() => {
    if (flags) setFlags(flags)
  }, [flags, setFlags])

  useEffect(() => {
    if (!siteId) return
    clearAdsb()
    apiFetch<{ tracks: Track[] }>(`/api/live/${siteId}`)
      .then((r) => seedTracks(r.tracks))
      .catch(() => {})
    const s = connectSocket({ token: getToken() })
    s.on('track', (m: TrackEvent) => upsertTrack(m.track))
    s.on('track_end', (m: TrackEndEvent) => removeTrack(m.track_id))
    s.on('adsb', (m: AdsbEvent) => upsertAircraft(m.aircraft))
    s.on('adsb_end', (m: AdsbEndEvent) => removeAircraft(m.icao24))
    s.on('incident_open', (m: IncidentOpenEvent) =>
      pushFeed({ kind: 'incidente', ...m, at: new Date() }),
    )
    s.on('alert', (m: AlertEvent) => pushFeed({ kind: 'alerta', ...m, at: new Date() }))
    return () => {
      s.disconnect()
    }
  }, [
    siteId,
    seedTracks,
    upsertTrack,
    removeTrack,
    pushFeed,
    upsertAircraft,
    removeAircraft,
    clearAdsb,
  ])

  function logout() {
    clearSession()
    setUser(null)
    clearTracks()
    clearFeed()
    clearAdsb()
    router.replace('/login')
  }

  const links = [
    ...NAV_LINKS,
    ...(user != null && ['admin', 'operador'].includes(user.papel)
      ? [{ href: '/config', label: 'Config' }]
      : []),
    ...(user?.papel === 'admin' ? [{ href: '/usuarios', label: 'Usuários' }] : []),
  ]

  return (
    <div className="flex h-full flex-col">
      <header className="flex h-[52px] items-center gap-4 border-borda border-b bg-panel px-4">
        <div className="font-bold tracking-[0.5px]">
          SENTINELA<span className="text-accent">▲</span>
        </div>
        <nav className="flex flex-1 gap-1">
          {links.map((l) => {
            const active = l.href === '/' ? pathname === '/' : pathname.startsWith(l.href)
            return (
              <Link
                key={l.href}
                href={l.href}
                className={clsx(
                  'rounded-md px-3 py-1.5 font-medium',
                  active ? 'bg-panel-2 text-texto' : 'text-muted',
                )}
              >
                {l.label}
              </Link>
            )
          })}
        </nav>
        <span className="text-muted">
          {user?.nome} · {user?.papel}
        </span>
        <button
          type="button"
          className="cursor-pointer rounded-md border border-borda bg-transparent px-3.5 py-2 font-semibold text-sm text-texto hover:bg-panel-2"
          onClick={logout}
        >
          Sair
        </button>
      </header>
      <main className="relative min-h-0 flex-1">{children}</main>
    </div>
  )
}
