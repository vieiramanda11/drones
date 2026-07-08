import clsx from 'clsx'
import type { HTMLAttributes } from 'react'

export type CardProps = HTMLAttributes<HTMLDivElement>

export function Card({ className, children, ...props }: CardProps) {
  return (
    <div
      className={clsx(
        'rounded-[10px] border border-borda bg-panel p-4',
        className,
      )}
      {...props}
    >
      {children}
    </div>
  )
}
