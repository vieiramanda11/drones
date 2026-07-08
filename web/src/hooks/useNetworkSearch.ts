import { useQuery } from '@tanstack/react-query'
import { apiFetch } from '@utils/api'
import type { NetworkSearchResult } from '@/types/api'

// Busca nacional por serial — só dispara depois que o usuário submete.
export function useNetworkSearch(serial: string) {
  return useQuery({
    queryKey: ['network', serial],
    queryFn: () =>
      apiFetch<NetworkSearchResult>(
        `/api/network/search?serial=${encodeURIComponent(serial)}`,
      ),
    enabled: serial.length > 0,
    retry: false,
  })
}
