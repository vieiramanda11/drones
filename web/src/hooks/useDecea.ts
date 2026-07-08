import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { apiFetch } from '@utils/api'
import type { DeceaStatus, Notam } from '@/types/api'

export function useDeceaStatus() {
  return useQuery({
    queryKey: ['decea', 'status'],
    queryFn: () => apiFetch<DeceaStatus>('/api/decea/status'),
  })
}

// POST /api/decea/sync (admin) — dispara a sincronização; a página faz o refetch
// do status após alguns segundos.
export function useSyncDecea() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: () =>
      apiFetch<{ solicitado: boolean }>('/api/decea/sync', { method: 'POST' }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['decea'] }),
  })
}

// GET /api/decea/notams — a API pode responder como array direto ou {notams:[...]}.
export function useNotams() {
  return useQuery({
    queryKey: ['decea', 'notams'],
    queryFn: async () => {
      const res = await apiFetch<Notam[] | { notams: Notam[] }>('/api/decea/notams')
      if (Array.isArray(res)) return res
      return res?.notams ?? []
    },
  })
}
