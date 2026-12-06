'use client'

import { useActionState, useEffect, useRef } from 'react'
import type { Locale } from '@/i18n/config'
import { t, type LocalizedText } from '@/i18n/localize'
import type { ContactError, ContactField } from '@/lib/contact/validate'
import type { ContactState } from '@/app/[lang]/contacto/actions'

const COPY = {
  es: {
    name: 'Nombre',
    email: 'Email',
    type: 'Tipo de proyecto',
    message: 'Mensaje',
    send: 'Enviar',
    sending: 'Enviando…',
    thanks: 'Gracias. Te respondo pronto.',
    limited: 'Demasiados envíos seguidos. Intenta de nuevo en unos minutos.',
    failed: 'No se pudo enviar el mensaje. Inténtalo de nuevo en unos minutos.',
    errors: {
      name: { required: 'Escribe tu nombre.', tooLong: 'El nombre es demasiado largo.' },
      email: { required: 'Escribe tu email.', invalid: 'Escribe un email válido.' },
      message: { required: 'Cuéntame algo del proyecto.', tooShort: 'Cuéntame un poco más (mínimo 10 caracteres).', tooLong: 'El mensaje es demasiado largo.' },
    },
  },
  en: {
    name: 'Name',
    email: 'Email',
    type: 'Project type',
    message: 'Message',
    send: 'Send',
    sending: 'Sending…',
    thanks: "Thank you. I'll get back to you soon.",
    limited: 'Too many messages in a row. Please try again in a few minutes.',
    failed: "Your message couldn't be sent. Please try again in a few minutes.",
    errors: {
      name: { required: 'Please enter your name.', tooLong: 'That name is too long.' },
      email: { required: 'Please enter your email.', invalid: 'Please enter a valid email.' },
      message: { required: 'Tell me something about the project.', tooShort: 'Tell me a bit more (at least 10 characters).', tooLong: 'That message is too long.' },
    },
  },
} as const

type ViewProps = {
  projectTypes: LocalizedText[]
  locale: Locale
  state: ContactState
  pending: boolean
  action: (formData: FormData) => void
}

const field =
  'w-full border-b border-line bg-transparent py-3 text-lg outline-none transition-colors placeholder:text-muted focus-visible:border-accent aria-[invalid=true]:border-accent'

/** Formulario presentacional (testeable); `ContactForm` lo conecta con la Server Action. */
export function ContactFormView({ projectTypes, locale, state, pending, action }: ViewProps) {
  const c = COPY[locale]
  const form = useRef<HTMLFormElement>(null)
  const thanks = useRef<HTMLParagraphElement>(null)

  // Tras cada respuesta: foco al primer campo con error, o al mensaje de agradecimiento.
  useEffect(() => {
    if (!state) return
    if (state.ok) thanks.current?.focus()
    else form.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus()
  }, [state])

  if (state?.ok) {
    return (
      <p ref={thanks} role="status" tabIndex={-1} className="text-[clamp(1.5rem,3vw,2.5rem)] font-semibold tracking-[-0.01em] outline-none">
        {c.thanks}
      </p>
    )
  }
  const errors = (state && !state.ok ? state.errors : {}) as Partial<Record<ContactField, ContactError>>
  const values = state && !state.ok ? state.values : undefined
  const err = (f: ContactField) => {
    const code = errors[f]
    return code ? ((c.errors[f] as Record<string, string>)[code] ?? '') : ''
  }
  const describe = (f: ContactField) => (errors[f] ? `contact-${f}-error` : undefined)

  return (
    <form ref={form} action={action} noValidate className="grid gap-8">
      {state && !state.ok && state.rateLimited && (
        <p role="alert" className="font-mono text-sm text-accent">
          {c.limited}
        </p>
      )}
      {state && !state.ok && state.failed && (
        <p role="alert" className="font-mono text-sm text-accent">
          {c.failed}
        </p>
      )}
      <div className="grid gap-8 md:grid-cols-2">
        {(['name', 'email'] as const).map((f) => (
          <div key={f}>
            <label htmlFor={`contact-${f}`} className="font-mono text-[0.6875rem] uppercase tracking-widest text-muted">
              {c[f]}
            </label>
            <input
              id={`contact-${f}`}
              name={f}
              type={f === 'email' ? 'email' : 'text'}
              autoComplete={f === 'email' ? 'email' : 'name'}
              required
              defaultValue={values?.[f]}
              aria-invalid={errors[f] ? true : undefined}
              aria-describedby={describe(f)}
              className={field}
            />
            {errors[f] && (
              <p id={`contact-${f}-error`} className="mt-2 font-mono text-xs text-accent">
                {err(f)}
              </p>
            )}
          </div>
        ))}
      </div>
      <div>
        <label htmlFor="contact-type" className="font-mono text-[0.6875rem] uppercase tracking-widest text-muted">
          {c.type}
        </label>
        {/* `key`: React no actualiza el defaultValue de un <select> ya montado; al cambiar se remonta. */}
        <select
          key={values?.projectType ?? ''}
          id="contact-type"
          name="projectType"
          defaultValue={values?.projectType}
          className={`${field} cursor-pointer`}
        >
          {projectTypes.map((pt) => (
            <option key={pt.es} value={t(pt, locale)} className="bg-bg text-text">
              {t(pt, locale)}
            </option>
          ))}
        </select>
      </div>
      <div>
        <label htmlFor="contact-message" className="font-mono text-[0.6875rem] uppercase tracking-widest text-muted">
          {c.message}
        </label>
        <textarea
          id="contact-message"
          name="message"
          rows={5}
          required
          defaultValue={values?.message}
          aria-invalid={errors.message ? true : undefined}
          aria-describedby={describe('message')}
          className={`${field} resize-y`}
        />
        {errors.message && (
          <p id="contact-message-error" className="mt-2 font-mono text-xs text-accent">
            {err('message')}
          </p>
        )}
      </div>
      {/* Honeypot: invisible para personas y lectores de pantalla. */}
      <div aria-hidden="true" className="absolute -left-[9999px] h-px w-px overflow-hidden">
        <label htmlFor="contact-website">Website</label>
        <input id="contact-website" name="website" type="text" tabIndex={-1} autoComplete="off" />
      </div>
      <button
        type="submit"
        disabled={pending}
        className="group inline-flex min-h-14 w-fit items-center gap-4 border border-text px-8 font-mono text-sm uppercase tracking-widest transition-colors duration-300 hover:border-accent hover:bg-accent hover:text-bg disabled:cursor-wait disabled:opacity-60"
      >
        {pending ? c.sending : c.send}
        <span aria-hidden className="transition-transform duration-300 group-hover:translate-x-1">
          →
        </span>
      </button>
    </form>
  )
}

export function ContactForm({
  projectTypes,
  locale,
  submit,
}: {
  projectTypes: LocalizedText[]
  locale: Locale
  submit: (prev: ContactState, formData: FormData) => Promise<ContactState>
}) {
  const [state, action, pending] = useActionState(submit, null)
  return <ContactFormView projectTypes={projectTypes} locale={locale} state={state} pending={pending} action={action} />
}
