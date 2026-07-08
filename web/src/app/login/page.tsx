'use client'

import { Button, Input } from '@designSystem/index'
import { userAtom } from '@store/auth'
import { publicFetch, setToken } from '@utils/api'
import { useSetAtom } from 'jotai'
import { useRouter } from 'next/navigation'
import { type FormEvent, useState } from 'react'
import type { SessionUser } from '@/types/api'

export default function LoginPage() {
  const router = useRouter()
  const setUser = useSetAtom(userAtom)
  const [email, setEmail] = useState('admin@demo.com')
  const [senha, setSenha] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function submit(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      const r = await publicFetch<{ token: string; user: SessionUser }>(
        '/api/auth/login',
        { method: 'POST', body: JSON.stringify({ email, senha }) },
      )
      setToken(r.token)
      setUser(r.user)
      router.push('/')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'falha no login')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="grid h-full place-items-center">
      <form
        className="w-[360px] rounded-[10px] border border-borda bg-panel p-4"
        onSubmit={submit}
      >
        <div className="mb-4 text-center font-bold text-[22px]">
          SENTINELA<span className="text-accent">▲</span>
        </div>
        <p className="text-center text-muted">
          Monitoramento de espaço aéreo em baixa altitude
        </p>
        <Input
          label="E-mail"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          autoComplete="username"
        />
        <Input
          label="Senha"
          type="password"
          value={senha}
          onChange={(e) => setSenha(e.target.value)}
          autoComplete="current-password"
        />
        {error && <div className="mt-2.5 text-[13px] text-danger">{error}</div>}
        <Button type="submit" fullWidth className="mt-4" disabled={busy}>
          {busy ? 'Entrando…' : 'Entrar'}
        </Button>
        <p className="mt-3 text-center text-muted text-xs">
          demo: admin@demo.com / demo1234
        </p>
      </form>
    </div>
  )
}
