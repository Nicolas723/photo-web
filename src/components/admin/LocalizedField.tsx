'use client'

import { useId, useRef, useState } from 'react'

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
  /** Si se pasa, el botón de traducir se activa; devuelve el texto en inglés. */
  onTranslate?: (es: string) => Promise<string>
}

/** Par de campos es/en. El botón de traducir queda desactivado hasta que se le pase `onTranslate`. */
export function LocalizedField({ name, label: text, es = '', en = '', multiline, required, error, onTranslate }: Props) {
  const id = useId()
  const esRef = useRef<HTMLInputElement & HTMLTextAreaElement>(null)
  const enRef = useRef<HTMLInputElement & HTMLTextAreaElement>(null)
  const [busy, setBusy] = useState(false)
  const errId = error ? `${id}-err` : undefined
  const Tag = multiline ? 'textarea' : 'input'
  const extra = multiline ? { rows: 4 } : { type: 'text' }

  async function translate() {
    if (busy || !onTranslate || !esRef.current || !enRef.current) return
    setBusy(true)
    try {
      enRef.current.value = await onTranslate(esRef.current.value)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="grid gap-4 md:grid-cols-2">
      <div className="grid gap-1">
        <label htmlFor={`${id}-es`} className={label}>
          {text} (es)
        </label>
        <Tag
          {...extra}
          ref={esRef}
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
        <div className="flex items-center justify-between gap-2">
          <label htmlFor={`${id}-en`} className={label}>
            {text} (en)
          </label>
          <button
            type="button"
            onClick={translate}
            aria-disabled={!onTranslate || busy}
            title={onTranslate ? undefined : 'Disponible próximamente'}
            className="min-h-11 px-2 font-mono text-[0.6875rem] uppercase tracking-widest text-muted hover:text-accent aria-disabled:cursor-not-allowed aria-disabled:opacity-50 aria-disabled:hover:text-muted"
          >
            Traducir automáticamente
          </button>
        </div>
        <Tag {...extra} ref={enRef} id={`${id}-en`} name={`${name}_en`} defaultValue={en ?? ''} className={field} />
      </div>
    </div>
  )
}
