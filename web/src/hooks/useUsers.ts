import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { apiFetch } from '@utils/api'
import type { AppUser, Papel } from '@/types/api'

export function useUsers() {
  return useQuery({
    queryKey: ['users'],
    queryFn: () => apiFetch<{ users: AppUser[] }>('/api/users').then((r) => r.users),
    retry: false,
  })
}

export interface CreateUserInput {
  nome: string
  email: string
  senha: string
  papel: Papel
}

export function useCreateUser() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (body: CreateUserInput) =>
      apiFetch('/api/users', { method: 'POST', body: JSON.stringify(body) }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['users'] }),
  })
}
