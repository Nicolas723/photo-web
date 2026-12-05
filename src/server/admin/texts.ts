import { z } from 'zod'
import { LOCALES, type Locale } from '@/i18n/config'
import { photoRefSchema } from '@/server/content/mappers'
import { MAX_SOCIAL } from './texts-constants'

/** Valores enviados, para repoblar el formulario (React 19 lo reinicia tras cada envío). */
export type FormValues = Record<string, string | string[]>

export type TextFormState =
  | { ok: true; values: FormValues }
  | { ok: false; errors: Record<string, string>; values?: FormValues }
  | null

export function submittedValues(f: FormData): FormValues {
  const out: FormValues = {}
  for (const [k, v] of f.entries()) {
    if (typeof v !== 'string') continue
    const prev = out[k]
    out[k] = prev === undefined ? v : Array.isArray(prev) ? [...prev, v] : [prev, v]
  }
  return out
}

const str = (f: FormData, k: string): string => {
  const v = f.get(k)
  return typeof v === 'string' ? v : ''
}

/** Lista guardada como JSON en un campo oculto; inválida o ausente → []. */
export function jsonList(f: FormData, k: string): unknown[] {
  try {
    const v: unknown = JSON.parse(str(f, k) || '[]')
    return Array.isArray(v) ? v : []
  } catch {
    return []
  }
}

/** Entero con formato español: "1.000" miles con punto, coma decimal. Solo enteros; si no, null. */
export function parseSpanishInt(raw: unknown): number | null {
  if (typeof raw !== 'string') return null
  const v = raw.trim().replace(/\s/g, '')
  const normalized = /^\d{1,3}(\.\d{3})+(,0+)?$/.test(v) ? v.replace(/\./g, '').replace(/,.*$/, '') : v.replace(/,0+$/, '')
  return /^\d+$/.test(normalized) ? Number(normalized) : null
}

// ---- Esquemas ----------------------------------------------------------------

const required = 'Obligatorio.'
const tooLong = 'Demasiado largo.'
const lt = (max: number, mandatory = true) =>
  z.object({
    es: mandatory ? z.string().trim().min(1, required).max(max, tooLong) : z.string().trim().max(max, tooLong),
    en: z.string().trim().max(max, tooLong).nullable(),
  })

const ltFromForm = (f: FormData, name: string) => ({ es: str(f, `${name}_es`).trim(), en: str(f, `${name}_en`).trim() || null })
const ltOf = (v: unknown) => {
  const o = (v && typeof v === 'object' ? v : {}) as Record<string, unknown>
  return { es: typeof o.es === 'string' ? o.es.trim() : '', en: typeof o.en === 'string' && o.en.trim() ? o.en.trim() : null }
}
const blank = (v: { es: string; en: string | null }) => !v.es && !v.en

const scene = z.enum(['grafito', 'papel'], 'Elige una escena.')

const aboutSchema = z.object({
  scene,
  title: lt(120),
  intro: lt(600),
  body: z.array(lt(3000)).max(20, 'Máximo 20 párrafos.'),
  facts: z.array(z.object({ label: lt(60), value: lt(120) })).max(12, 'Máximo 12 datos.'),
  portrait: photoRefSchema
    .extend({ alt: lt(300) })
    .optional(),
})

const contactSchema = z.object({
  scene,
  title: lt(120),
  intro: lt(600),
  projectTypes: z.array(lt(80)).min(1, 'Añade al menos un tipo de proyecto.').max(20, 'Máximo 20 tipos.'),
})

const httpsUrl = z
  .string()
  .trim()
  .max(300, tooLong)
  .refine((u) => {
    try {
      return new URL(u).protocol === 'https:'
    } catch {
      return false
    }
  }, 'La dirección debe empezar por https://')

const settingsSchema = z.object({
  siteName: z.string().trim().min(1, required).max(80, tooLong),
  enabledLocales: z.array(z.enum(LOCALES)).min(1),
  nav: z.object({ work: lt(40), about: lt(40), contact: lt(40), cta: lt(60) }),
  footer: z.object({
    tagline: lt(160),
    email: z.string().trim().max(200, tooLong).pipe(z.email('Correo no válido.')),
    phone: z.string().trim().max(40, tooLong).nullable(),
    location: lt(120),
  }),
  social: z
    .array(z.object({ label: z.string().trim().min(1, required).max(40, tooLong), url: httpsUrl }))
    .max(MAX_SOCIAL, `Máximo ${MAX_SOCIAL} redes.`),
})

export type ParseResult<T> = { success: true; data: T } | { success: false; errors: Record<string, string> }

function run<T>(schema: z.ZodType<T>, input: unknown): ParseResult<T> {
  const r = schema.safeParse(input)
  if (r.success) return { success: true, data: r.data }
  const errors: Record<string, string> = {}
  for (const issue of r.error.issues) {
    const key = issue.path.map(String).join('.') || 'form'
    errors[key] ??= issue.message
    if (issue.path.length > 1) errors[String(issue.path[0])] ??= issue.message // la lista/sección muestra el primer error
  }
  return { success: false, errors }
}

const cleanLt = (list: unknown[]) => list.map(ltOf).filter((v) => !blank(v))

export function parseAboutForm(f: FormData) {
  const portraitRaw = str(f, 'portrait')
  let portrait: unknown
  if (portraitRaw) {
    try {
      portrait = JSON.parse(portraitRaw)
    } catch {
      portrait = { photoId: '' }
    }
  }
  return run(aboutSchema, {
    scene: str(f, 'scene'),
    title: ltFromForm(f, 'title'),
    intro: ltFromForm(f, 'intro'),
    body: cleanLt(jsonList(f, 'body')),
    facts: jsonList(f, 'facts')
      .map((x) => {
        const o = (x && typeof x === 'object' ? x : {}) as Record<string, unknown>
        return { label: ltOf(o.label), value: ltOf(o.value) }
      })
      .filter((x) => !(blank(x.label) && blank(x.value))),
    portrait,
  })
}

export function parseContactForm(f: FormData) {
  return run(contactSchema, {
    scene: str(f, 'scene'),
    title: ltFromForm(f, 'title'),
    intro: ltFromForm(f, 'intro'),
    projectTypes: cleanLt(jsonList(f, 'projectTypes')),
  })
}

export function parseSettingsForm(f: FormData) {
  // `es` siempre activo, aunque el formulario no lo envíe (checkbox desactivado).
  const enabledLocales: Locale[] = f.get('locale_en') === 'on' ? ['es', 'en'] : ['es']
  return run(settingsSchema, {
    siteName: str(f, 'siteName'),
    enabledLocales,
    nav: {
      work: ltFromForm(f, 'nav_work'),
      about: ltFromForm(f, 'nav_about'),
      contact: ltFromForm(f, 'nav_contact'),
      cta: ltFromForm(f, 'nav_cta'),
    },
    footer: {
      tagline: ltFromForm(f, 'footer_tagline'),
      email: str(f, 'footer_email'),
      phone: str(f, 'footer_phone').trim() || null,
      location: ltFromForm(f, 'footer_location'),
    },
    social: jsonList(f, 'social')
      .map((x) => {
        const o = (x && typeof x === 'object' ? x : {}) as Record<string, unknown>
        return { label: typeof o.label === 'string' ? o.label : '', url: typeof o.url === 'string' ? o.url : '' }
      })
      .filter((x) => x.label.trim() || x.url.trim()),
  })
}

export const galleryLimitSchema = z.number().int('Debe ser un número entero.').min(1, 'Mínimo 1.').max(500, 'Máximo 500.')
