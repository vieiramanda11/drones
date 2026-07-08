// Sessão do usuário (persistida em localStorage, mesma chave 'user' do MVP).
import { atomWithStorage } from 'jotai/utils'
import type { SessionUser } from '@/types/api'

export const userAtom = atomWithStorage<SessionUser | null>('user', null, undefined, {
  getOnInit: true,
})
