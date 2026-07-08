import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { apiFetch } from '@utils/api'
import type {
  Incident,
  IncidentDetailData,
  IncidentPoint,
  IncidentReport,
} from '@/types/api'

export function useIncidents(status: string) {
  return useQuery({
    queryKey: ['incidents', status],
    queryFn: () =>
      apiFetch<{ incidents: Incident[] }>(
        `/api/incidents${status ? `?status=${status}` : ''}`,
      ).then((r) => r.incidents),
  })
}

export function useIncident(id: string) {
  return useQuery({
    queryKey: ['incident', id],
    queryFn: () => apiFetch<IncidentDetailData>(`/api/incidents/${id}`),
  })
}

export function useIncidentPoints(id: string) {
  return useQuery({
    queryKey: ['incident-points', id],
    queryFn: () =>
      apiFetch<{ points: IncidentPoint[] }>(`/api/incidents/${id}/points`).then(
        (r) => r.points,
      ),
  })
}

function useIncidentAction(action: 'ack' | 'close') {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (id: string) =>
      apiFetch(`/api/incidents/${id}/${action}`, { method: 'POST' }),
    onSuccess: (_data, id) => {
      queryClient.invalidateQueries({ queryKey: ['incident', id] })
      queryClient.invalidateQueries({ queryKey: ['incidents'] })
    },
  })
}

export function useAckIncident() {
  return useIncidentAction('ack')
}

export function useCloseIncident() {
  return useIncidentAction('close')
}

export function useGenerateReport() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (id: string) =>
      apiFetch<{ report: IncidentReport }>(`/api/incidents/${id}/report`, {
        method: 'POST',
      }),
    onSuccess: (_data, id) =>
      queryClient.invalidateQueries({ queryKey: ['incident', id] }),
  })
}
