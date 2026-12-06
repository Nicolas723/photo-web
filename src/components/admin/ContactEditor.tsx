'use client'

import { useState } from 'react'
import { saveContactDraft } from '@/app/admin/(panel)/textos/actions'
import type { TextFormState } from '@/server/admin/texts'
import { LocalizedField } from './LocalizedField'
import { PreviewFrame } from './PreviewFrame'
import { ListEditor, LtInput, FormStatus, errorsOf, field, labelCls, parseSentList, sentValues, submitBtn, useTextForm, val, withIds, type Lt } from './text-form'

export type ContactInitial = { scene: 'grafito' | 'papel'; title: Lt; intro: Lt; projectTypes: Lt[] }

type ViewProps = {
  initial: ContactInitial
  state: TextFormState
  pending: boolean
  action: (formData: FormData) => void
  saves?: number
}

export function ContactEditorView({ initial, state, pending, action, saves = 0 }: ViewProps) {
  const sent = sentValues(state)
  const errors = errorsOf(state)
  const [types, setTypes] = useState(() => withIds(parseSentList<Lt>(sent, 'projectTypes', initial.projectTypes)))
  return (
    <div className="grid gap-8 xl:grid-cols-[minmax(0,40rem)_minmax(0,1fr)] [&>*]:min-w-0">
      <form action={action} noValidate className="grid gap-8">
        <FormStatus state={state} okText="Borrador guardado. Publícalo con la barra inferior." />
        <div className="grid gap-1">
          <label htmlFor="contact-scene" className={labelCls}>
            Escena
          </label>
          <select id="contact-scene" name="scene" defaultValue={val(sent, 'scene', initial.scene)} className={field}>
            <option value="grafito">Grafito (oscura)</option>
            <option value="papel">Papel (clara)</option>
          </select>
        </div>
        <LocalizedField name="title" label="Título" es={val(sent, 'title_es', initial.title.es)} en={val(sent, 'title_en', initial.title.en)} required error={errors.title ?? errors['title.es']} />
        <LocalizedField name="intro" label="Introducción" es={val(sent, 'intro_es', initial.intro.es)} en={val(sent, 'intro_en', initial.intro.en)} multiline required error={errors.intro ?? errors['intro.es']} />
        <ListEditor<Lt>
          legend="Tipos de proyecto"
          name="projectTypes"
          itemName="Tipo"
          items={types}
          setItems={setTypes}
          blank={() => ({ es: '', en: '' })}
          addLabel="Añadir tipo"
          max={20}
          error={errors.projectTypes}
          render={(item, update) => <LtInput label="Tipo" value={item} onChange={update} />}
        />
        <button type="submit" disabled={pending} className={submitBtn}>
          {pending ? 'Guardando…' : 'Guardar borrador'}
        </button>
      </form>
      <PreviewFrame key={saves} path="/contacto" />
    </div>
  )
}

export function ContactEditor(props: Omit<ViewProps, 'state' | 'pending' | 'action' | 'saves'>) {
  const { state, run, pending, version, saves } = useTextForm(saveContactDraft)
  return <ContactEditorView key={version} {...props} state={state} pending={pending} action={run} saves={saves} />
}
