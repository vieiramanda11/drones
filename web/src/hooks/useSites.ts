import { useQuery } from '@tanstack/react-query'
import { apiFetch } from '@utils/api'
import type { Site } from '@/types/api'

export function useSites() {
  return useQuery({
    queryKey: ['sites'],
    queryFn: () => apiFetch<{ sites: Site[] }>('/api/sites').then((r) => r.sites),
  })
}
