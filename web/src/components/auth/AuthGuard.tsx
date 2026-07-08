'use client'

// Guard client-side: sem token em localStorage, volta para /login.
// A rota pública /share/[token] fica fora deste guard.
import { getToken } from '@utils/api'
import { useRouter } from 'next/navigation'
import { type ReactNode, useEffect, useState } from 'react'

export function AuthGuard({ children }: { children: ReactNode }) {
  const router = useRouter()
  const [authorized, setAuthorized] = useState(false)

  useEffect(() => {
    if (!getToken()) {
      router.replace('/login')
      return
    }
    setAuthorized(true)
  }, [router])

  if (!authorized) return null
  return <>{children}</>
}
