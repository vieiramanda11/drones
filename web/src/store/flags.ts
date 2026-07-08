import { atom } from 'jotai'
import type { Flags } from '@/types/api'

// Feature flags efetivas do tenant. Preenchido no Shell a partir do useFlags
// (GET /api/flags) para que BaseMapSwitcher e outras telas consultem sem
// refetch. `null` = ainda não carregado.
export const flagsAtom = atom<Flags | null>(null)
