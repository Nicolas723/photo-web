'use client'

import { useId } from 'react'

const field =
  'w-full border-b border-line bg-transparent py-2 text-lg outline-none transition-colors focus-visible:border-accent aria-[invalid=true]:border-accent'
const label = 'font-mono text-[0.6875rem] uppercase tracking-widest text-muted'

type Props = {
  /** Prefijo de los nombres: `${name}_es` y `${name}_en`. */
  name: string
  label: string
  es?: string
  en?: string | null
  multiline?: boolean
  required?: boolean
  error?: string
}

/** Par de campos es/en; el inglés se escribe a mano. */
export function LocalizedField({ name, label: text, es = '', en = '', multiline, required, error }: Props) {
  const id = useId()
  const errId = error ? `${id}-err` : undefined
  const Tag = multiline ? 'textarea' : 'input'
  const extra = multiline ? { rows: 4 } : { type: 'text' }

  return (
    <div className="grid gap-4 md:grid-cols-2">
      <div className="grid gap-1">
        <label htmlFor={`${id}-es`} className={label}>
          {text} (es)
        </label>
        <Tag
          {...extra}
          id={`${id}-es`}
          name={`${name}_es`}
          defaultValue={es}
          required={required}
          aria-invalid={error ? true : undefined}
          aria-describedby={errId}
          className={field}
        />
        {error && (
          <p id={errId} className="font-mono text-sm text-accent">
            {error}
          </p>
        )}
      </div>
      <div className="grid gap-1">
        <label htmlFor={`${id}-en`} className={label}>
          {text} (en)
        </label>
        <Tag {...extra} id={`${id}-en`} name={`${name}_en`} defaultValue={en ?? ''} className={field} />
      </div>
    </div>
  )
}
