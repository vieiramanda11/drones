import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { apiFetch } from '@utils/api'
import type { WatchlistItem } from '@/types/api'

export function useWatchlist() {
  return useQuery({
    queryKey: ['watchlist'],
    queryFn: () =>
      apiFetch<{ watchlist: WatchlistItem[] }>('/api/watchlist').then(
        (r) => r.watchlist,
      ),
  })
}

export interface AddWatchlistInput {
  tipo: 'white' | 'black'
  drone_serial: string
  nota: string
}

export function useAddWatchlist() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (body: AddWatchlistInput) =>
      apiFetch('/api/watchlist', { method: 'POST', body: JSON.stringify(body) }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['watchlist'] }),
  })
}

export function useRemoveWatchlist() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (id: string) =>
      apiFetch(`/api/watchlist/${id}`, { method: 'DELETE' }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['watchlist'] }),
  })
}
