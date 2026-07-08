import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { apiFetch } from '@utils/api'
import type { Polygon } from 'geojson'
import type { Frz, Geofence, GeofenceRegras, Severidade } from '@/types/api'

export function useGeofences(siteId?: string | null) {
  return useQuery({
    queryKey: ['geofences', siteId],
    enabled: !!siteId,
    queryFn: () =>
      apiFetch<{ geofences: Geofence[] }>('/api/geofences').then((r) =>
        r.geofences.filter((g) => g.site_id === siteId),
      ),
  })
}

export function useFrz() {
  return useQuery({
    queryKey: ['frz'],
    queryFn: () => apiFetch<{ frz: Frz[] }>('/api/frz').then((r) => r.frz),
  })
}

export interface CreateGeofenceInput {
  site_id: string
  nome: string
  severidade: Severidade
  regras: GeofenceRegras
  geom: Polygon
}

export function useCreateGeofence() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (body: CreateGeofenceInput) =>
      apiFetch('/api/geofences', { method: 'POST', body: JSON.stringify(body) }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['geofences'] }),
  })
}

export function useDeleteGeofence() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (id: string) =>
      apiFetch(`/api/geofences/${id}`, { method: 'DELETE' }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['geofences'] }),
  })
}
