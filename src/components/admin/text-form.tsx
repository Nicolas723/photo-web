'use client'

import { useActionState, useId, useState, type ReactNode } from 'react'
import type { FormValues, TextFormState } from '@/server/admin/texts'
import { SortableList } from './SortableList'
import { TranslateControls } from './translation'

export const field =
  'w-full border-b border-line bg-transparent py-2 text-lg outline-none transition-colors focus-visible:border-accent aria-[invalid=true]:border-accent'
export const labelCls = 'font-mono text-[0.6875rem] uppercase tracking-widest text-muted'
export const smallBtn =
  'inline-flex min-h-11 items-center border border-line px-4 font-mono text-xs uppercase tracking-widest transition-colors hover:border-accent hover:text-accent'
export const submitBtn =
  'inline-flex min-h-12 w-fit items-center border border-text px-6 font-mono text-sm uppercase tracking-widest transition-colors hover:border-accent hover:bg-accent hover:text-bg disabled:opacity-60'

/**
 * Estado de un formulario de borrador. React 19 reinicia los campos tras cada envío: cada respuesta
 * remonta el formulario (`version`) para que tome los valores devueltos; `saves` solo cambia al
 * guardar con éxito (recarga la vista previa).
 */
export function useTextForm(action: (prev: TextFormState, formData: FormData) => Promise<TextFormState>) {
  const [state, run, pending] = useActionState(action, null)
  const [seen, setSeen] = useState(state)
  const [version, setVersion] = useState(0)
  const [saves, setSaves] = useState(0)
  if (state !== seen) {
    setSeen(state)
    setVersion((n) => n + 1)
    if (state?.ok) setSaves((n) => n + 1)
  }
  return { state, run, pending, version, saves }
}

export function sentValues(state: TextFormState): FormValues | undefined {
  return state?.values
}

/** Valor de un campo: lo enviado si lo hay (aunque sea vacío), si no el inicial. */
export function val(sent: FormValues | undefined, key: string, fallback: string | null | undefined): string {
  if (!sent) return fallback ?? ''
  const v = sent[key]
  return typeof v === 'string' ? v : ''
}

export function parseSentList<T>(sent: FormValues | undefined, key: string, fallback: T[]): T[] {
  if (!sent) return fallback
  try {
    const v: unknown = JSON.parse(typeof sent[key] === 'string' ? (sent[key] as string) || '[]' : '[]')
    return Array.isArray(v) ? (v as T[]) : []
  } catch {
    return []
  }
}

export function FormStatus({ state, okText }: { state: TextFormState; okText: string }) {
  const errors = state && !state.ok ? state.errors : null
  return (
    <>
      {errors && (
        <div role="alert" className="grid gap-1 font-mono text-sm text-accent">
          <p>{errors.form ?? 'Revisa los campos marcados.'}</p>
        </div>
      )}
      {state?.ok && (
        <p role="status" className="font-mono text-sm">
          {okText}
        </p>
      )}
    </>
  )
}

export const errorsOf = (state: TextFormState): Record<string, string> => (state && !state.ok ? state.errors : {})

export type Lt = { es: string; en: string }
export const toLt = (v?: { es: string; en?: string | null }): Lt => ({ es: v?.es ?? '', en: v?.en ?? '' })

/** Par es/en controlado (para filas de listas). */
export function LtInput({ label, value, onChange, multiline, error }: { label: string; value: Lt; onChange: (v: Lt) => void; multiline?: boolean; error?: string }) {
  const id = useId()
  const Tag = multiline ? 'textarea' : 'input'
  const extra = multiline ? { rows: 3 } : { type: 'text' }
  return (
    <div className="grid gap-3 md:grid-cols-2">
      <div className="grid gap-1">
        <label htmlFor={`${id}-es`} className={labelCls}>
          {label} (es)
        </label>
        <Tag {...extra} id={`${id}-es`} value={value.es} onChange={(e) => onChange({ ...value, es: e.target.value })} aria-invalid={error ? true : undefined} aria-describedby={error ? `${id}-err` : undefined} className={field} />
        {error && <p id={`${id}-err`} className="font-mono text-sm text-accent">{error}</p>}
      </div>
      <div className="grid gap-1">
        <div className="flex items-center justify-between gap-2">
          <label htmlFor={`${id}-en`} className={labelCls}>
            {label} (en)
          </label>
          <TranslateControls getEs={() => value.es} onResult={(en) => onChange({ ...value, en })} />
        </div>
        <Tag {...extra} id={`${id}-en`} value={value.en} onChange={(e) => onChange({ ...value, en: e.target.value })} className={field} />
      </div>
    </div>
  )
}

export type WithId<T> = T & { id: string }
let counter = 0
export const newId = () => `n${++counter}`
export const withIds = <T,>(list: T[]): WithId<T>[] => list.map((x, i) => ({ ...x, id: `i${i}` }))

type ListProps<T> = {
  legend: string
  /** Nombre del campo oculto con la lista en JSON (sin los ids). */
  name: string
  items: WithId<T>[]
  setItems: (items: WithId<T>[]) => void
  blank: () => T
  addLabel: string
  itemName: string
  max?: number
  error?: string
  render: (item: WithId<T>, update: (patch: Partial<T>) => void, index: number) => ReactNode
}

/** Lista repetible y reordenable; se serializa en un campo oculto. */
export function ListEditor<T>({ legend, name, items, setItems, blank, addLabel, itemName, max, error, render }: ListProps<T>) {
  const errId = `${useId()}-err`
  const json = JSON.stringify(items.map((item) => ({ ...item, id: undefined })))
  const update = (id: string, patch: Partial<T>) => setItems(items.map((x) => (x.id === id ? { ...x, ...patch } : x)))
  return (
    <fieldset className="grid gap-4 border border-line p-4" aria-describedby={error ? `${errId}` : undefined}>
      <legend className={`${labelCls} px-2`}>{legend}</legend>
      <input type="hidden" name={name} value={json} />
      {items.length > 0 && (
        <SortableList
          label={legend}
          items={items}
          getId={(x) => x.id}
          getLabel={(x) => `${itemName} ${items.indexOf(x) + 1}`}
          onReorder={(ids) => setItems(ids.map((id) => items.find((x) => x.id === id)!))}
          renderItem={(item) => (
            <div className="grid gap-3">
              {render(item, (patch) => update(item.id, patch), items.indexOf(item))}
              <button type="button" className={`${smallBtn} w-fit`} onClick={() => setItems(items.filter((x) => x.id !== item.id))}>
                Quitar {itemName.toLowerCase()} {items.indexOf(item) + 1}
              </button>
            </div>
          )}
        />
      )}
      {error && <p id={errId} className="font-mono text-sm text-accent">{error}</p>}
      <button
        type="button"
        className={`${smallBtn} w-fit`}
        aria-disabled={max !== undefined && items.length >= max}
        onClick={() => (max === undefined || items.length < max) && setItems([...items, { ...blank(), id: newId() } as WithId<T>])}
      >
        {addLabel}
      </button>
    </fieldset>
  )
}
