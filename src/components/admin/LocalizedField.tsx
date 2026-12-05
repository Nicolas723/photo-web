'use client'

import { useId, useRef } from 'react'
import { TranslateControls, type TranslateAction } from './translation'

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
  /** Acción de traducir; por defecto la del `TranslationProvider` del panel. */
  translate?: TranslateAction
  /** Si la traducción está disponible; por defecto lo que diga el `TranslationProvider`. */
  available?: boolean
}

/** Par de campos es/en. El botón de traducir rellena el campo en inglés, que sigue siendo editable. */
export function LocalizedField({ name, label: text, es = '', en = '', multiline, required, error, translate, available }: Props) {
  const id = useId()
  const esRef = useRef<HTMLInputElement & HTMLTextAreaElement>(null)
  const enRef = useRef<HTMLInputElement & HTMLTextAreaElement>(null)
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
          <TranslateControls
            getEs={() => esRef.current?.value ?? ''}
            onResult={(t) => {
              if (enRef.current) enRef.current.value = t
            }}
            translate={translate}
            available={available}
          />
        </div>
        <Tag {...extra} ref={enRef} id={`${id}-en`} name={`${name}_en`} defaultValue={en ?? ''} className={field} />
      </div>
    </div>
  )
}
