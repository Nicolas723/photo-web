'use client'

import { useId, useState, useTransition } from 'react'
import type { GalleryActionResult } from '@/app/admin/(panel)/galerias/actions'
import { galleryBackground } from '@/lib/gallery/style'
import type { GalleryStyle } from '@/lib/gallery/style-schema'
import { MIN_TEXT_CONTRAST, contrastRatio } from '@/theme/contrast'

const HEX = /^#[0-9a-fA-F]{6}$/
const DEFAULT_STYLE: GalleryStyle = { bg: { kind: 'solid', color: '#161714' }, text: '#e8e2d4', accent: '#e0532f' }
const DIRECTIONS = [
  ['to-b', 'Hacia abajo'],
  ['to-r', 'Hacia la derecha'],
  ['to-br', 'Diagonal'],
] as const

const label = 'font-mono text-[0.6875rem] uppercase tracking-widest text-muted'
const field = 'border-b border-line bg-transparent py-2 outline-none focus-visible:border-accent'
const button = 'inline-flex min-h-11 items-center border px-4 font-mono text-xs uppercase tracking-widest transition-colors disabled:cursor-not-allowed disabled:opacity-60'

/** Selector de color con campo hexadecimal; solo emite valores válidos. */
export function HexField({ text, value, onChange }: { text: string; value: string; onChange: (v: string) => void }) {
  const id = useId()
  const [draft, setDraft] = useState(value)
  const [last, setLast] = useState(value)
  if (value !== last) {
    setLast(value)
    setDraft(value)
  }
  return (
    <div className="grid gap-1">
      <label htmlFor={id} className={label}>
        {text}
      </label>
      <div className="flex items-center gap-2">
        <input type="color" aria-label={`${text} (selector)`} value={value} onChange={(e) => onChange(e.target.value)} className="h-11 w-11 shrink-0 cursor-pointer border border-line bg-transparent p-0" />
        <input
          id={id}
          type="text"
          value={draft}
          maxLength={7}
          spellCheck={false}
          aria-invalid={!HEX.test(draft)}
          onChange={(e) => {
            setDraft(e.target.value)
            if (HEX.test(e.target.value)) onChange(e.target.value.toLowerCase())
          }}
          className={`${field} w-28 font-mono text-sm`}
        />
      </div>
    </div>
  )
}

type Props = { galleryId: string; initial: GalleryStyle | null; onSave: (galleryId: string, style: GalleryStyle | null) => Promise<GalleryActionResult> }

export function GalleryStyleEditor({ galleryId, initial, onSave }: Props) {
  const [style, setStyle] = useState<GalleryStyle>(initial ?? DEFAULT_STYLE)
  const [message, setMessage] = useState('')
  const [busy, start] = useTransition()
  const bg = style.bg
  const bgEdge = bg.kind === 'solid' ? [bg.color] : [bg.from, bg.to]
  const lowest = Math.min(...bgEdge.map((c) => contrastRatio(style.text, c)))

  const run = (value: GalleryStyle | null) => {
    setMessage('')
    start(async () => {
      try {
        const r = await onSave(galleryId, value)
        if (r.ok) {
          setMessage(value ? 'Estilo guardado.' : 'Estilo quitado.')
          if (!value) setStyle(DEFAULT_STYLE)
        } else setMessage('No se pudo guardar el estilo.')
      } catch {
        setMessage('No se pudo guardar el estilo.')
      }
    })
  }

  return (
    <section aria-labelledby="style-title" className="grid max-w-3xl gap-4">
      <h2 id="style-title" className="text-xl font-semibold tracking-tight">
        Colores de la galería
      </h2>
      <fieldset className="grid gap-2">
        <legend className={label}>Fondo</legend>
        <div className="flex gap-4">
          {(['solid', 'gradient'] as const).map((k) => (
            <label key={k} className="flex min-h-11 items-center gap-2 text-sm">
              <input
                type="radio"
                name="bg-kind"
                checked={bg.kind === k}
                onChange={() =>
                  setStyle({
                    ...style,
                    bg: k === 'solid' ? { kind: 'solid', color: bg.kind === 'solid' ? bg.color : bg.from } : { kind: 'gradient', from: bg.kind === 'solid' ? bg.color : bg.from, to: bg.kind === 'solid' ? '#000000' : bg.to, direction: bg.kind === 'gradient' ? bg.direction : 'to-b' },
                  })
                }
              />
              {k === 'solid' ? 'Color liso' : 'Degradado'}
            </label>
          ))}
        </div>
      </fieldset>
      <div className="flex flex-wrap items-end gap-6">
        {bg.kind === 'solid' ? (
          <HexField text="Color de fondo" value={bg.color} onChange={(color) => setStyle({ ...style, bg: { kind: 'solid', color } })} />
        ) : (
          <>
            <HexField text="Desde" value={bg.from} onChange={(from) => setStyle({ ...style, bg: { ...bg, from } })} />
            <HexField text="Hasta" value={bg.to} onChange={(to) => setStyle({ ...style, bg: { ...bg, to } })} />
            <div className="grid gap-1">
              <label htmlFor="bg-direction" className={label}>
                Dirección
              </label>
              <select id="bg-direction" value={bg.direction} onChange={(e) => setStyle({ ...style, bg: { ...bg, direction: e.target.value as typeof bg.direction } })} className={`${field} min-h-11`}>
                {DIRECTIONS.map(([v, l]) => (
                  <option key={v} value={v}>
                    {l}
                  </option>
                ))}
              </select>
            </div>
          </>
        )}
        <HexField text="Texto" value={style.text} onChange={(text) => setStyle({ ...style, text })} />
        <HexField text="Acento" value={style.accent} onChange={(accent) => setStyle({ ...style, accent })} />
      </div>
      <div data-testid="style-preview" className="border border-line p-6" style={{ background: galleryBackground(style), color: style.text }}>
        <p className="text-2xl font-semibold">Así se verá la galería</p>
        <p className="mt-1 text-sm" style={{ color: style.accent }}>
          Color de acento
        </p>
      </div>
      {lowest < MIN_TEXT_CONTRAST && (
        <p role="status" className="text-sm">
          Contraste bajo ({lowest.toFixed(1)}:1; se recomienda {MIN_TEXT_CONTRAST}:1): el texto puede costar de leer sobre el fondo.
        </p>
      )}
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" disabled={busy} onClick={() => run(style)} className={`${button} border-accent text-accent`}>
          {busy ? 'Guardando…' : 'Guardar estilo'}
        </button>
        {initial && (
          <button type="button" disabled={busy} onClick={() => run(null)} className={`${button} border-line`}>
            Quitar estilo
          </button>
        )}
        <p role="status" className="font-mono text-xs text-muted">
          {message}
        </p>
      </div>
    </section>
  )
}
