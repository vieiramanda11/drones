import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { apiFetch } from '@utils/api'
import type { Frz } from '@/types/api'

export function useFrz() {
  return useQuery({
    queryKey: ['frz'],
    queryFn: () => apiFetch<{ frz: Frz[] }>('/api/frz').then((r) => r.frz),
  })
}

export interface ImportFrzInput {
  // FeatureCollection GeoJSON já parseado.
  geojson: unknown
  fonte?: string
}

export function useImportFrz() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (body: ImportFrzInput) =>
      apiFetch<{ importados: number }>('/api/frz/import', {
        method: 'POST',
        body: JSON.stringify(body),
      }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['frz'] }),
  })
}

export function useRemoveFrz() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => apiFetch(`/api/frz/${id}`, { method: 'DELETE' }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['frz'] }),
  })
}
