'use client'

import { LtInput } from '../text-form'
import { ltIn, ltOut, type EditorProps } from './shared'
import { PhotoPicker } from '../PhotoPicker'
import { field, labelCls, smallBtn } from '../text-form'

export function ManifestoEditor({ section, onChange }: EditorProps<'manifesto'>) {
  return (
    <div className="grid gap-4">
      <LtInput label="Frase" multiline value={ltIn(section.text)} onChange={(v) => onChange({ ...section, text: ltOut(v) })} />
      <LtInput label="Etiqueta" value={ltIn(section.label)} onChange={(v) => onChange({ ...section, label: ltOut(v) })} />
    </div>
  )
}

export function CtaEditor({ section, onChange }: EditorProps<'cta'>) {
  return (
    <div className="grid gap-4">
      <LtInput label="Título" value={ltIn(section.title)} onChange={(v) => onChange({ ...section, title: ltOut(v) })} />
      <LtInput label="Texto del botón" value={ltIn(section.label)} onChange={(v) => onChange({ ...section, label: ltOut(v) })} />
    </div>
  )
}

export function MarqueeEditor({ section, onChange }: EditorProps<'marquee'>) {
  const set = (items: typeof section.items) => onChange({ ...section, items })
  return (
    <div className="grid gap-4">
      {section.items.map((item, i) => (
        <div key={i} className="grid gap-2 border border-line p-3">
          <LtInput label={`Texto ${i + 1}`} value={ltIn(item)} onChange={(v) => set(section.items.map((x, j) => (j === i ? ltOut(v) : x)))} />
          <button type="button" className={`${smallBtn} w-fit`} aria-disabled={section.items.length === 1} onClick={() => section.items.length > 1 && set(section.items.filter((_, j) => j !== i))}>
            Quitar texto {i + 1}
          </button>
        </div>
      ))}
      <button type="button" className={`${smallBtn} w-fit`} onClick={() => set([...section.items, { es: 'Texto', en: null }])}>
        Añadir texto
      </button>
    </div>
  )
}

export function TextImageEditor({ section, onChange, photos, mediaBaseUrl }: EditorProps<'textImage'>) {
  return (
    <div className="grid gap-4">
      <LtInput label="Título" value={ltIn(section.title)} onChange={(v) => onChange({ ...section, title: ltOut(v) })} />
      <LtInput label="Texto" multiline value={ltIn(section.body)} onChange={(v) => onChange({ ...section, body: ltOut(v) })} />
      <div className="grid gap-1">
        <label className={labelCls} htmlFor={`side-${section.id}`}>
          Lado de la imagen
        </label>
        <select id={`side-${section.id}`} className={field} value={section.side} onChange={(e) => onChange({ ...section, side: e.target.value as 'left' | 'right' })}>
          <option value="left">Izquierda</option>
          <option value="right">Derecha</option>
        </select>
      </div>
      <PhotoPicker
        photos={photos}
        mediaBaseUrl={mediaBaseUrl}
        label="Foto"
        value={section.photo.photoId === 'pendiente' ? null : section.photo}
        onChange={(ref) => ref && onChange({ ...section, photo: ref })}
      />
    </div>
  )
}
