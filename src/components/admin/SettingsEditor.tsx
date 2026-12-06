'use client'

import { useActionState, useState } from 'react'
import { saveGalleryLimit, saveSettingsDraft } from '@/app/admin/(panel)/ajustes/actions'
import type { TextFormState } from '@/server/admin/texts'
import { MAX_SOCIAL } from '@/server/admin/texts-constants'
import { LocalizedField } from './LocalizedField'
import { PreviewFrame } from './PreviewFrame'
import { ListEditor, FormStatus, errorsOf, field, labelCls, parseSentList, sentValues, smallBtn, submitBtn, useTextForm, val, withIds, type Lt } from './text-form'

type Social = { label: string; url: string }

export type SettingsInitial = {
  siteName: string
  enabledLocales: string[]
  nav: { work: Lt; about: Lt; contact: Lt; cta: Lt }
  footer: { tagline: Lt; email: string; phone: string; location: Lt }
  social: Social[]
}

type ViewProps = {
  initial: SettingsInitial
  state: TextFormState
  pending: boolean
  action: (formData: FormData) => void
  saves?: number
}

export function SettingsEditorView({ initial, state, pending, action, saves = 0 }: ViewProps) {
  const sent = sentValues(state)
  const errors = errorsOf(state)
  const [social, setSocial] = useState(() => withIds(parseSentList<Social>(sent, 'social', initial.social)))
  const enChecked = sent ? sent.locale_en === 'on' : initial.enabledLocales.includes('en')
  const lt = (name: string, v: Lt, label: string, error?: string) => (
    <LocalizedField name={name} label={label} es={val(sent, `${name}_es`, v.es)} en={val(sent, `${name}_en`, v.en)} required error={error} />
  )

  return (
    <div className="grid gap-8 xl:grid-cols-[minmax(0,40rem)_minmax(0,1fr)] [&>*]:min-w-0">
      <form action={action} noValidate className="grid gap-8">
        <FormStatus state={state} okText="Borrador guardado. Publícalo con la barra inferior." />

        <div className="grid gap-1">
          <label htmlFor="set-site" className={labelCls}>
            Nombre del sitio
          </label>
          <input
            id="set-site"
            name="siteName"
            defaultValue={val(sent, 'siteName', initial.siteName)}
            required
            aria-invalid={errors.siteName ? true : undefined}
            aria-describedby={errors.siteName ? 'set-site-err' : undefined}
            className={field}
          />
          {errors.siteName && (
            <p id="set-site-err" className="font-mono text-sm text-accent">
              {errors.siteName}
            </p>
          )}
        </div>

        <fieldset className="grid gap-2 border border-line p-4">
          <legend className={`${labelCls} px-2`}>Idiomas activos</legend>
          <label className="flex min-h-11 items-center gap-2">
            <input type="checkbox" checked disabled readOnly /> Español (siempre activo)
          </label>
          <label className="flex min-h-11 items-center gap-2">
            <input type="checkbox" name="locale_en" defaultChecked={enChecked} /> Inglés
          </label>
        </fieldset>

        <fieldset className="grid gap-6 border border-line p-4">
          <legend className={`${labelCls} px-2`}>Navegación</legend>
          {lt('nav_work', initial.nav.work, 'Trabajo', errors['nav.work.es'])}
          {lt('nav_about', initial.nav.about, 'Sobre mí', errors['nav.about.es'])}
          {lt('nav_contact', initial.nav.contact, 'Contacto', errors['nav.contact.es'])}
          {lt('nav_cta', initial.nav.cta, 'Botón de contacto', errors['nav.cta.es'])}
        </fieldset>

        <fieldset className="grid gap-6 border border-line p-4">
          <legend className={`${labelCls} px-2`}>Pie y contacto</legend>
          {lt('footer_tagline', initial.footer.tagline, 'Lema', errors['footer.tagline.es'])}
          <div className="grid gap-1">
            <label htmlFor="set-email" className={labelCls}>
              Correo
            </label>
            <input
              id="set-email"
              name="footer_email"
              type="email"
              defaultValue={val(sent, 'footer_email', initial.footer.email)}
              required
              aria-invalid={errors['footer.email'] ? true : undefined}
              aria-describedby={errors['footer.email'] ? 'set-email-err' : undefined}
              className={field}
            />
            {errors['footer.email'] && (
              <p id="set-email-err" className="font-mono text-sm text-accent">
                {errors['footer.email']}
              </p>
            )}
          </div>
          <div className="grid gap-1">
            <label htmlFor="set-phone" className={labelCls}>
              Teléfono (opcional)
            </label>
            <input id="set-phone" name="footer_phone" type="tel" defaultValue={val(sent, 'footer_phone', initial.footer.phone)} className={field} />
          </div>
          {lt('footer_location', initial.footer.location, 'Ubicación', errors['footer.location.es'])}
        </fieldset>

        <ListEditor<Social>
          legend="Redes sociales"
          name="social"
          itemName="Red"
          items={social}
          setItems={setSocial}
          blank={() => ({ label: '', url: '' })}
          addLabel="Añadir red"
          max={MAX_SOCIAL}
          error={errors.social}
          render={(item, update, i) => (
            <div className="grid gap-3 md:grid-cols-2">
              <div className="grid gap-1">
                <label htmlFor={`soc-l-${item.id}`} className={labelCls}>
                  Nombre de la red {i + 1}
                </label>
                <input id={`soc-l-${item.id}`} value={item.label} onChange={(e) => update({ label: e.target.value })} className={field} />
              </div>
              <div className="grid gap-1">
                <label htmlFor={`soc-u-${item.id}`} className={labelCls}>
                  Dirección https de la red {i + 1}
                </label>
                <input id={`soc-u-${item.id}`} type="url" inputMode="url" value={item.url} onChange={(e) => update({ url: e.target.value })} className={field} />
              </div>
            </div>
          )}
        />

        <button type="submit" disabled={pending} className={submitBtn}>
          {pending ? 'Guardando…' : 'Guardar borrador'}
        </button>
      </form>
      <PreviewFrame key={saves} path="/" />
    </div>
  )
}

export function SettingsEditor(props: Omit<ViewProps, 'state' | 'pending' | 'action' | 'saves'>) {
  const { state, run, pending, version, saves } = useTextForm(saveSettingsDraft)
  return <SettingsEditorView key={version} {...props} state={state} pending={pending} action={run} saves={saves} />
}

/** Límite de fotos por galería: se guarda directamente (no es borrador). */
export function GalleryLimitForm({ initial }: { initial: number }) {
  const [state, action, pending] = useActionState(saveGalleryLimit, null)
  const sent = sentValues(state)
  const errors = errorsOf(state)
  return (
    <form action={action} noValidate key={state ? JSON.stringify(state) : 'init'} className="grid max-w-xl gap-4 border border-line p-6">
      <h2 className="text-xl font-semibold tracking-tight">Fotos por galería</h2>
      <p className="text-sm text-muted">Máximo de fotos por galería privada (1 a 500). Se aplica al momento, sin publicar.</p>
      <FormStatus state={state} okText="Límite guardado." />
      <div className="grid gap-1">
        <label htmlFor="set-gallery-limit" className={labelCls}>
          Límite
        </label>
        <input
          id="set-gallery-limit"
          name="galleryLimit"
          inputMode="numeric"
          defaultValue={val(sent, 'galleryLimit', String(initial))}
          aria-invalid={errors.galleryLimit ? true : undefined}
          aria-describedby={errors.galleryLimit ? 'set-gl-err' : undefined}
          className={`${field} w-40`}
        />
        {errors.galleryLimit && (
          <p id="set-gl-err" className="font-mono text-sm text-accent">
            {errors.galleryLimit}
          </p>
        )}
      </div>
      <button type="submit" disabled={pending} className={`${smallBtn} w-fit`}>
        {pending ? 'Guardando…' : 'Guardar límite'}
      </button>
    </form>
  )
}
