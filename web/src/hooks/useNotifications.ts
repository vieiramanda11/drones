import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { apiFetch } from '@utils/api'
import type { CreateNotifTargetInput, NotifTarget } from '@/types/api'

export function useNotifTargets() {
  return useQuery({
    queryKey: ['notif-targets'],
    queryFn: () =>
      apiFetch<{ targets: NotifTarget[] }>('/api/notifications/targets').then(
        (r) => r.targets,
      ),
  })
}

export function useAddNotifTarget() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (body: CreateNotifTargetInput) =>
      apiFetch<NotifTarget>('/api/notifications/targets', {
        method: 'POST',
        body: JSON.stringify(body),
      }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['notif-targets'] }),
  })
}

export function useSetNotifTargetActive() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ id, ativo }: { id: string; ativo: boolean }) =>
      apiFetch(`/api/notifications/targets/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ ativo }),
      }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['notif-targets'] }),
  })
}

export function useRemoveNotifTarget() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (id: string) =>
      apiFetch(`/api/notifications/targets/${id}`, { method: 'DELETE' }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['notif-targets'] }),
  })
}

// POST /api/notifications/test (admin) — dispara um alerta de teste para os
// destinatários ativos e devolve quantos foram atingidos.
export function useTestAlert() {
  return useMutation({
    mutationFn: () =>
      apiFetch<{ enviado: boolean; alvos_ativos: number }>('/api/notifications/test', {
        method: 'POST',
      }),
  })
}
