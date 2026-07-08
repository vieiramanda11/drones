'use client'

import clsx from 'clsx'
import { type InputHTMLAttributes, useId } from 'react'

export type InputProps = InputHTMLAttributes<HTMLInputElement> & {
  label?: string
}

export function Input({ label, className, id, ...props }: InputProps) {
  const generatedId = useId()
  const inputId = id ?? generatedId

  return (
    <div className="flex w-full flex-col">
      {label && (
        <label htmlFor={inputId} className="mt-2.5 mb-1 text-muted text-xs">
          {label}
        </label>
      )}
      <input
        id={inputId}
        className={clsx(
          'w-full rounded-md border border-borda bg-panel-2 px-2.5 py-2 text-texto placeholder:text-muted/70 focus:outline-2 focus:outline-accent disabled:opacity-50',
          className,
        )}
        {...props}
      />
    </div>
  )
}
