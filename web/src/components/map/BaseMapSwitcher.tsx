'use client'

// Segmented control pequeno no canto do mapa para trocar o base map.
// Lista só os base maps habilitados pelas flags do tenant; a escolha é
// persistida em localStorage (chave 'basemap').
import { BASE_MAPS, type BaseMapId, DEFAULT_BASEMAP, MAPTILER_KEY } from '@utils/map'
import { flagsAtom } from '@store/flags'
import { useAtomValue } from 'jotai'
import clsx from 'clsx'
import type { Flags } from '@/types/api'

const STORAGE_KEY = 'basemap'

// Quais base maps estão disponíveis dado o conjunto de flags. `ruas` sempre;
// `escuro` só com map_dark; `satelite` só com map_satellite; maptiler_* só
// com map_provider_maptiler E a key presente no build.
export function enabledBaseMaps(flags: Flags | null): BaseMapId[] {
  const ids: BaseMapId[] = ['ruas']
  if (flags?.map_dark) ids.push('escuro')
  if (flags?.map_satellite) ids.push('satelite')
  if (flags?.map_provider_maptiler && MAPTILER_KEY) {
    ids.push('maptiler_escuro', 'maptiler_satelite')
  }
  return ids
}

// Escolha inicial: localStorage se ainda habilitada; senão 'escuro' se
// habilitado; senão 'ruas'.
export function initialBaseMap(enabled: BaseMapId[]): BaseMapId {
  if (typeof window !== 'undefined') {
    const saved = window.localStorage.getItem(STORAGE_KEY) as BaseMapId | null
    if (saved && enabled.includes(saved)) return saved
  }
  if (enabled.includes(DEFAULT_BASEMAP)) return DEFAULT_BASEMAP
  return 'ruas'
}

const LABELS: Record<BaseMapId, string> = Object.fromEntries(
  BASE_MAPS.map((b) => [b.id, b.label]),
) as Record<BaseMapId, string>

export function BaseMapSwitcher({
  value,
  onChange,
  flags: flagsProp,
}: {
  value: BaseMapId
  onChange: (id: BaseMapId) => void
  // Override das flags (share não tem flags autenticadas). Se omitido, lê o
  // flagsAtom preenchido pelo Shell.
  flags?: Flags | null
}) {
  const atomFlags = useAtomValue(flagsAtom)
  const flags = flagsProp !== undefined ? flagsProp : atomFlags
  const enabled = enabledBaseMaps(flags)

  // Só há o que escolher se houver mais de um base map habilitado.
  if (enabled.length < 2) return null

  function select(id: BaseMapId) {
    if (id === value) return
    window.localStorage.setItem(STORAGE_KEY, id)
    onChange(id)
  }

  return (
    <div className="absolute top-3 left-3 z-[5] flex gap-0.5 rounded-lg border border-borda bg-panel/90 p-0.5 text-xs">
      {enabled.map((id) => (
        <button
          key={id}
          type="button"
          onClick={() => select(id)}
          className={clsx(
            'cursor-pointer rounded-md px-2.5 py-1 font-medium',
            id === value ? 'bg-panel-2 text-texto' : 'text-muted hover:text-texto',
          )}
        >
          {LABELS[id]}
        </button>
      ))}
    </div>
  )
}
