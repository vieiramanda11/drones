import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { apiFetch } from '@utils/api'
import type { FlagKey, Flags } from '@/types/api'

export function useFlags() {
  return useQuery({
    queryKey: ['flags'],
    queryFn: () => apiFetch<{ flags: Flags }>('/api/flags').then((r) => r.flags),
  })
}

// PUT /api/flags/:chave (admin). Invalida a query para o Shell reidratar o
// flagsAtom.
export function useSetFlag() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ chave, valor }: { chave: FlagKey; valor: boolean }) =>
      apiFetch(`/api/flags/${chave}`, {
        method: 'PUT',
        body: JSON.stringify({ valor }),
      }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['flags'] }),
  })
}
