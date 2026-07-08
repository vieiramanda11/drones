import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { apiFetch } from '@utils/api'
import type { CreateSarpasInput, SarpasAuth } from '@/types/api'

export function useSarpas() {
  return useQuery({
    queryKey: ['sarpas'],
    queryFn: () =>
      apiFetch<{ authorizations: SarpasAuth[] }>('/api/sarpas').then((r) => r.authorizations),
  })
}

export function useAddSarpas() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (body: CreateSarpasInput) =>
      apiFetch<SarpasAuth>('/api/sarpas', {
        method: 'POST',
        body: JSON.stringify(body),
      }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['sarpas'] }),
  })
}

export function useRemoveSarpas() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => apiFetch(`/api/sarpas/${id}`, { method: 'DELETE' }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['sarpas'] }),
  })
}
