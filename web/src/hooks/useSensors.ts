import { useQuery } from '@tanstack/react-query'
import { apiFetch } from '@utils/api'
import type { Sensor } from '@/types/api'

export function useSensors() {
  return useQuery({
    queryKey: ['sensors'],
    queryFn: () =>
      apiFetch<{ sensors: Sensor[] }>('/api/sensors').then((r) => r.sensors),
    refetchInterval: 10_000,
  })
}
