import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { apiFetch } from '@utils/api'
import type { CreateWebhookInput, Webhook } from '@/types/api'

export function useWebhooks() {
  return useQuery({
    queryKey: ['webhooks'],
    queryFn: () =>
      apiFetch<{ webhooks: Webhook[] }>('/api/webhooks').then((r) => r.webhooks),
  })
}

// O POST devolve o secret completo UMA única vez — a página captura via
// mutateAsync e exibe num alerta copiável.
export type CreatedWebhook = Webhook & { secret: string }

export function useAddWebhook() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (body: CreateWebhookInput) =>
      apiFetch<CreatedWebhook>('/api/webhooks', {
        method: 'POST',
        body: JSON.stringify(body),
      }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['webhooks'] }),
  })
}

export function useRemoveWebhook() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => apiFetch(`/api/webhooks/${id}`, { method: 'DELETE' }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['webhooks'] }),
  })
}
