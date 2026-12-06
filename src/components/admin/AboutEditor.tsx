'use client'

import { useState } from 'react'
import { saveAboutDraft } from '@/app/admin/(panel)/textos/actions'
import type { PickerPhoto } from '@/server/admin/photo-picker'
import type { TextFormState } from '@/server/admin/texts'
import type { PhotoRef } from '@/server/content/mappers'
import { LocalizedField } from './LocalizedField'
import { PhotoPicker } from './PhotoPicker'
import { PreviewFrame } from './PreviewFrame'
import { ListEditor, LtInput, FormStatus, errorsOf, field, labelCls, parseSentList, sentValues, submitBtn, toLt, useTextForm, val, withIds, type Lt } from './text-form'

type Fact = { label: Lt; value: Lt }

export type AboutInitial = {
  scene: 'grafito' | 'papel'
  title: Lt
  intro: Lt
  body: Lt[]
  facts: Fact[]
  portrait: PhotoRef | null
}

type ViewProps = {
  initial: AboutInitial
  photos: PickerPhoto[]
  mediaBaseUrl: string
  state: TextFormState
  pending: boolean
  action: (formData: FormData) => void
  saves?: number
}

export function AboutEditorView({ initial, photos, mediaBaseUrl, state, pending, action, saves = 0 }: ViewProps) {
  const sent = sentValues(state)
  const errors = errorsOf(state)
  const [body, setBody] = useState(() => withIds(parseSentList<Lt>(sent, 'body', initial.body)))
  const [facts, setFacts] = useState(() => withIds(parseSentList<Fact>(sent, 'facts', initial.facts)))
  const [portrait, setPortrait] = useState<PhotoRef | null>(() => {
    if (!sent) return initial.portrait
    try {
      return sent.portrait && typeof sent.portrait === 'string' ? (JSON.parse(sent.portrait) as PhotoRef) : null
    } catch {
      return null
    }
  })
  const alt = toLt(portrait?.alt)

  return (
    <div className="grid gap-8 xl:grid-cols-[minmax(0,40rem)_minmax(0,1fr)] [&>*]:min-w-0">
      <form action={action} noValidate className="grid gap-8">
        <FormStatus state={state} okText="Borrador guardado. Publícalo con la barra inferior." />
        <div className="grid gap-1">
          <label htmlFor="about-scene" className={labelCls}>
            Escena
          </label>
          <select id="about-scene" name="scene" defaultValue={val(sent, 'scene', initial.scene)} className={field}>
            <option value="grafito">Grafito (oscura)</option>
            <option value="papel">Papel (clara)</option>
          </select>
        </div>
        <LocalizedField name="title" label="Título" es={val(sent, 'title_es', initial.title.es)} en={val(sent, 'title_en', initial.title.en)} required error={errors.title ?? errors['title.es']} />
        <LocalizedField name="intro" label="Introducción" es={val(sent, 'intro_es', initial.intro.es)} en={val(sent, 'intro_en', initial.intro.en)} multiline required error={errors.intro ?? errors['intro.es']} />

        <ListEditor<Lt>
          legend="Párrafos"
          name="body"
          itemName="Párrafo"
          items={body}
          setItems={setBody}
          blank={() => ({ es: '', en: '' })}
          addLabel="Añadir párrafo"
          max={20}
          error={errors.body}
          render={(item, update) => <LtInput label="Texto" multiline value={item} onChange={update} />}
        />

        <ListEditor<Fact>
          legend="Datos"
          name="facts"
          itemName="Dato"
          items={facts}
          setItems={setFacts}
          blank={() => ({ label: { es: '', en: '' }, value: { es: '', en: '' } })}
          addLabel="Añadir dato"
          max={12}
          error={errors.facts}
          render={(item, update) => (
            <>
              <LtInput label="Etiqueta" value={item.label} onChange={(label) => update({ label })} />
              <LtInput label="Valor" value={item.value} onChange={(value) => update({ value })} />
            </>
          )}
        />

        <fieldset className="grid gap-4 border border-line p-4">
          <legend className={`${labelCls} px-2`}>Retrato (opcional)</legend>
          <input type="hidden" name="portrait" value={portrait ? JSON.stringify(portrait) : ''} />
          <PhotoPicker photos={photos} mediaBaseUrl={mediaBaseUrl} value={portrait} onChange={setPortrait} label="Retrato" />
          {portrait && (
            <LtInput
              label="Texto alternativo"
              value={alt}
              onChange={(v) => setPortrait({ ...portrait, alt: { es: v.es, en: v.en || null } })}
              error={errors['portrait.alt.es'] ? 'El texto alternativo en español es obligatorio.' : undefined}
            />
          )}
        </fieldset>

        <button type="submit" disabled={pending} className={submitBtn}>
          {pending ? 'Guardando…' : 'Guardar borrador'}
        </button>
      </form>
      <PreviewFrame key={saves} path="/sobre-mi" />
    </div>
  )
}

export function AboutEditor(props: Omit<ViewProps, 'state' | 'pending' | 'action' | 'saves'>) {
  const { state, run, pending, version, saves } = useTextForm(saveAboutDraft)
  return <AboutEditorView key={version} {...props} state={state} pending={pending} action={run} saves={saves} />
}
