import { useQuery } from '@tanstack/react-query'
import { apiFetch } from '@utils/api'
import type { AnalyticsSummary } from '@/types/api'

export function useAnalyticsSummary(siteId: string | null, days: number) {
  return useQuery({
    queryKey: ['analytics', siteId, days],
    queryFn: () =>
      apiFetch<AnalyticsSummary>(
        `/api/analytics/summary?site_id=${siteId}&days=${days}`,
      ),
    enabled: !!siteId,
  })
}
