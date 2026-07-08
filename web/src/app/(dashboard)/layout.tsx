'use client'

import { AuthGuard } from '@components/auth/AuthGuard'
import { Shell } from '@components/shell/Shell'
import type { ReactNode } from 'react'

export default function DashboardLayout({ children }: { children: ReactNode }) {
  return (
    <AuthGuard>
      <Shell>{children}</Shell>
    </AuthGuard>
  )
}
