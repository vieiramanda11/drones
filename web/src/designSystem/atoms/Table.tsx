import clsx from 'clsx'
import type { TableHTMLAttributes } from 'react'

export type TableProps = TableHTMLAttributes<HTMLTableElement>

// Tabela densa da "sala de operações": thead em caps, linhas com hover.
export function Table({ className, children, ...props }: TableProps) {
  return (
    <table
      className={clsx(
        'w-full border-collapse text-left',
        '[&_th]:border-borda [&_th]:border-b [&_th]:px-2.5 [&_th]:py-2 [&_th]:font-medium [&_th]:text-muted [&_th]:text-xs [&_th]:uppercase',
        '[&_td]:border-borda [&_td]:border-b [&_td]:px-2.5 [&_td]:py-2',
        '[&_tbody_tr:hover_td]:bg-panel',
        className,
      )}
      {...props}
    >
      {children}
    </table>
  )
}
