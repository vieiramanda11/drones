'use client'

import clsx from 'clsx'
import { type SelectHTMLAttributes, useId } from 'react'

export type SelectProps = SelectHTMLAttributes<HTMLSelectElement> & {
  label?: string
}

export function Select({ label, className, id, children, ...props }: SelectProps) {
  const generatedId = useId()
  const selectId = id ?? generatedId

  return (
    <div className="flex w-full flex-col">
      {label && (
        <label htmlFor={selectId} className="mt-2.5 mb-1 text-muted text-xs">
          {label}
        </label>
      )}
      <select
        id={selectId}
        className={clsx(
          'w-full rounded-md border border-borda bg-panel-2 px-2.5 py-2 text-texto focus:outline-2 focus:outline-accent disabled:opacity-50',
          className,
        )}
        {...props}
      >
        {children}
      </select>
    </div>
  )
}
