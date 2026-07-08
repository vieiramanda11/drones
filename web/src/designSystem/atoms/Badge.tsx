import clsx from 'clsx'
import type { ReactNode } from 'react'

export type BadgeVariant =
  | 'autorizado'
  | 'nao_autorizado'
  | 'desconhecido'
  | 'baixa'
  | 'media'
  | 'alta'
  | 'critica'
  | 'neutro'

export type BadgeProps = {
  variant?: BadgeVariant
  children: ReactNode
  className?: string
}

const variantClasses: Record<BadgeVariant, string> = {
  autorizado: 'bg-ok/15 text-ok',
  nao_autorizado: 'bg-danger/20 text-danger',
  desconhecido: 'bg-warn/15 text-warn',
  baixa: 'bg-slate-800 text-muted',
  media: 'bg-warn/15 text-warn',
  alta: 'bg-orange-500/20 text-orange-400',
  critica: 'bg-danger/20 text-danger',
  neutro: 'bg-slate-800 text-muted',
}

export function Badge({ variant = 'neutro', children, className }: BadgeProps) {
  return (
    <span
      className={clsx(
        'inline-block rounded-[10px] px-2 py-px font-bold text-[11px]',
        variantClasses[variant],
        className,
      )}
    >
      {children}
    </span>
  )
}
