'use client'

// Gestão de usuários (admin only — a API rejeita os demais papéis).
import { Badge, Button, Card, Input, Select, Table } from '@designSystem/index'
import { useCreateUser, useUsers } from '@hooks/useUsers'
import { type FormEvent, useState } from 'react'
import type { Papel } from '@/types/api'

export default function UsersPage() {
  const { data: users = [], error: listError } = useUsers()
  const createUser = useCreateUser()
  const [form, setForm] = useState({
    nome: '',
    email: '',
    senha: '',
    papel: 'operador' as Papel,
  })
  const [error, setError] = useState<string | null>(null)

  async function add(e: FormEvent) {
    e.preventDefault()
    setError(null)
    try {
      await createUser.mutateAsync(form)
      setForm({ nome: '', email: '', senha: '', papel: 'operador' })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'erro ao criar usuário')
    }
  }

  return (
    <div className="mx-auto h-full max-w-[1100px] overflow-auto p-5">
      <h2 className="mt-0 mb-4 font-bold text-xl">Usuários</h2>
      <Card className="mb-4">
        <form className="flex flex-wrap items-end gap-3" onSubmit={add}>
          <div className="min-w-[140px] flex-1">
            <Input
              label="Nome"
              value={form.nome}
              onChange={(e) => setForm({ ...form, nome: e.target.value })}
            />
          </div>
          <div className="min-w-[140px] flex-1">
            <Input
              label="E-mail"
              type="email"
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
            />
          </div>
          <div className="min-w-[140px] flex-1">
            <Input
              label="Senha"
              type="password"
              value={form.senha}
              onChange={(e) => setForm({ ...form, senha: e.target.value })}
            />
          </div>
          <div className="max-w-[140px] min-w-[120px] flex-1">
            <Select
              label="Papel"
              value={form.papel}
              onChange={(e) => setForm({ ...form, papel: e.target.value as Papel })}
            >
              <option>admin</option>
              <option>operador</option>
              <option>leitor</option>
            </Select>
          </div>
          <div className="max-w-[120px] min-w-[100px] flex-1">
            <Button type="submit" fullWidth>
              Criar
            </Button>
          </div>
        </form>
      </Card>
      {(error || listError) && (
        <div className="mb-3 text-[13px] text-danger">
          {error ?? listError?.message}
        </div>
      )}
      <Table>
        <thead>
          <tr>
            <th>Nome</th>
            <th>E-mail</th>
            <th>Papel</th>
            <th>Desde</th>
          </tr>
        </thead>
        <tbody>
          {users.map((u) => (
            <tr key={u.id}>
              <td>{u.nome}</td>
              <td>{u.email}</td>
              <td>
                <Badge variant="neutro">{u.papel}</Badge>
              </td>
              <td>{new Date(u.criado_em).toLocaleDateString('pt-BR')}</td>
            </tr>
          ))}
        </tbody>
      </Table>
      <p className="mt-4 text-muted">
        Papéis: <b>admin</b> gerencia tudo; <b>operador</b> atua em incidentes, zonas e
        watchlist; <b>leitor</b> apenas visualiza (dado de piloto mascarado em fase
        futura — LGPD by design).
      </p>
    </div>
  )
}
