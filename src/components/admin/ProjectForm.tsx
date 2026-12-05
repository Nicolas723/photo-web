'use client'

import { useActionState, useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { CATEGORIES, CATEGORY_LABEL, DEFAULT_SCENE, VIEW_IDS, VIEW_LABEL, type Category, type ViewId } from '@/content/model'
import type { SaveProjectState } from '@/app/admin/(panel)/proyectos/actions'
import type { AdminProject } from '@/server/admin/projects'
import { LocalizedField } from './LocalizedField'

const field =
  'w-full border-b border-line bg-transparent py-2 text-lg outline-none transition-colors focus-visible:border-accent aria-[invalid=true]:border-accent'
const label = 'font-mono text-[0.6875rem] uppercase tracking-widest text-muted'
const small =
  'inline-flex min-h-11 items-center border border-line px-4 font-mono text-xs uppercase tracking-widest transition-colors hover:border-accent hover:text-accent'

export const ERROR_COPY: Record<string, string> = {
  taken: 'Ya existe un proyecto con esa dirección.',
  invalid: 'Revisa este campo.',
  'not-enabled': 'La vista por defecto debe estar habilitada.',
  'no-photos': 'Añade al menos una foto lista antes de publicar',
  'missing-alt': 'Hay fotos sin texto alternativo. Complétalo en la pestaña Fotos antes de publicar.',
  unauthorized: 'Sesión caducada. Entra de nuevo.',
  forbidden: 'No tienes permiso para hacer esto.',
  failed: 'No se pudo guardar. Inténtalo de nuevo.',
}
const msg = (code?: string) => (code ? (ERROR_COPY[code] ?? ERROR_COPY.invalid) : undefined)

type Credit = { label: { es: string; en?: string | null }; value: string }

type ViewProps = {
  project?: AdminProject
  state: SaveProjectState
  pending: boolean
  action: (formData: FormData) => void
}

export function ProjectFormView({ project, state, pending, action }: ViewProps) {
  const form = useRef<HTMLFormElement>(null)
  const errors = state && !state.ok ? state.errors : {}
  // Tras enviar, React 19 reinicia el formulario: se repuebla con lo enviado (el wrapper lo remonta).
  const sent = state?.values
  const val = (k: string, fallback: string | number | null | undefined): string => {
    if (!sent) return String(fallback ?? '')
    const v = sent[k]
    return typeof v === 'string' ? v : ''
  }
  const checked = (k: string, fallback: boolean | undefined) => (sent ? k in sent : fallback)
  const [category, setCategory] = useState<Category>(() => (val('category', project?.category ?? 'eventos') as Category) || 'eventos')
  const [credits, setCredits] = useState<Credit[]>(() => {
    if (!sent) return project?.credits ?? []
    try {
      const c: unknown = JSON.parse(val('credits', '[]') || '[]')
      return Array.isArray(c) ? (c as Credit[]) : []
    } catch {
      return []
    }
  })
  const [enabled, setEnabled] = useState<ViewId[]>(() =>
    sent ? ([] as string[]).concat(sent.enabledViews ?? []) as ViewId[] : (project?.gallery.enabledViews ?? ['grid']),
  )

  // Tras un error, el foco va al primer campo inválido.
  useEffect(() => {
    if (state && !state.ok) form.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus()
  }, [state])

  const err = (k: string) => msg(errors[k])
  const slugErr = err('slug')
  const yearErr = err('year')
  const viewErr = err('gallery.defaultView') ?? err('gallery.enabledViews')
  const setCredit = (i: number, patch: Partial<Credit>) => setCredits((c) => c.map((x, j) => (j === i ? { ...x, ...patch } : x)))

  return (
    <form ref={form} action={action} noValidate className="grid max-w-3xl gap-8">
      {project && <input type="hidden" name="id" value={project.id} />}
      {state && !state.ok && (
        <p role="alert" className="font-mono text-sm text-accent">
          {err('form') ?? 'Revisa los campos marcados.'}
        </p>
      )}
      {state?.ok && (
        <p role="status" className="font-mono text-sm">
          Proyecto guardado.
        </p>
      )}

      <LocalizedField name="title" label="Título" es={val('title_es', project?.title.es)} en={val('title_en', project?.title.en)} required error={err('title')} />

      <div className="grid gap-1">
        <label htmlFor="pf-slug" className={label}>
          Dirección (slug)
        </label>
        <input
          id="pf-slug"
          name="slug"
          defaultValue={val('slug', project?.slug)}
          placeholder="Se genera desde el título"
          aria-invalid={slugErr ? true : undefined}
          aria-describedby={slugErr ? 'pf-slug-err' : undefined}
          className={field}
        />
        {slugErr && (
          <p id="pf-slug-err" className="font-mono text-sm text-accent">
            {slugErr}
          </p>
        )}
      </div>

      <LocalizedField name="summary" label="Resumen" es={val('summary_es', project?.summary.es)} en={val('summary_en', project?.summary.en)} required error={err('summary')} />
      <LocalizedField
        name="description"
        label="Descripción"
        es={val('description_es', project?.description.es)}
        en={val('description_en', project?.description.en)}
        multiline
        required
        error={err('description')}
      />

      <div className="grid gap-6 md:grid-cols-3">
        <div className="grid gap-1">
          <label htmlFor="pf-category" className={label}>
            Categoría
          </label>
          <select
            id="pf-category"
            name="category"
            value={category}
            onChange={(e) => setCategory(e.target.value as Category)}
            className={field}
          >
            {CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {CATEGORY_LABEL[c].es}
              </option>
            ))}
          </select>
        </div>
        <div className="grid gap-1">
          <label htmlFor="pf-scene" className={label}>
            Escena
          </label>
          <select id="pf-scene" name="scene" defaultValue={val('scene', project?.scene ?? '')} className={field}>
            <option value="">Según la categoría ({DEFAULT_SCENE[category]})</option>
            <option value="grafito">Grafito (oscura)</option>
            <option value="papel">Papel (clara)</option>
          </select>
        </div>
        <div className="grid gap-1">
          <label htmlFor="pf-year" className={label}>
            Año
          </label>
          <input
            id="pf-year"
            name="year"
            inputMode="numeric"
            defaultValue={val('year', project?.year ?? new Date().getFullYear())}
            aria-invalid={yearErr ? true : undefined}
            aria-describedby={yearErr ? 'pf-year-err' : undefined}
            className={field}
          />
          {yearErr && (
            <p id="pf-year-err" className="font-mono text-sm text-accent">
              {yearErr}
            </p>
          )}
        </div>
      </div>

      <div className="grid gap-6 md:grid-cols-2">
        <div className="grid gap-1">
          <label htmlFor="pf-location" className={label}>
            Lugar
          </label>
          <input id="pf-location" name="location" defaultValue={val('location', project?.location)} className={field} />
        </div>
        <div className="grid gap-1">
          <label htmlFor="pf-tags" className={label}>
            Etiquetas (separadas por comas, máx. 12)
          </label>
          <input
            id="pf-tags"
            name="tags"
            defaultValue={val('tags', project?.tags.join(', '))}
            aria-invalid={errors.tags ? true : undefined}
            aria-describedby={errors.tags ? 'pf-tags-err' : undefined}
            className={field}
          />
          {errors.tags && (
            <p id="pf-tags-err" className="font-mono text-sm text-accent">
              Máximo 12 etiquetas.
            </p>
          )}
        </div>
      </div>

      <fieldset className="grid gap-4 border border-line p-4">
        <legend className={`${label} px-2`}>Créditos</legend>
        <input type="hidden" name="credits" value={JSON.stringify(credits)} />
        {credits.map((c, i) => (
          <div key={i} className="grid gap-3 border-b border-line pb-4 md:grid-cols-[1fr_1fr_1fr_auto] md:items-end">
            <div className="grid gap-1">
              <label htmlFor={`pf-cl-es-${i}`} className={label}>
                Rol (es)
              </label>
              <input id={`pf-cl-es-${i}`} value={c.label.es} onChange={(e) => setCredit(i, { label: { ...c.label, es: e.target.value } })} className={field} />
            </div>
            <div className="grid gap-1">
              <label htmlFor={`pf-cl-en-${i}`} className={label}>
                Rol (en)
              </label>
              <input id={`pf-cl-en-${i}`} value={c.label.en ?? ''} onChange={(e) => setCredit(i, { label: { ...c.label, en: e.target.value } })} className={field} />
            </div>
            <div className="grid gap-1">
              <label htmlFor={`pf-cv-${i}`} className={label}>
                Nombre
              </label>
              <input id={`pf-cv-${i}`} value={c.value} onChange={(e) => setCredit(i, { value: e.target.value })} className={field} />
            </div>
            <button type="button" className={small} onClick={() => setCredits((l) => l.filter((_, j) => j !== i))}>
              Quitar
            </button>
          </div>
        ))}
        {errors.credits && <p className="font-mono text-sm text-accent">Cada crédito necesita rol (es) y nombre.</p>}
        <button type="button" className={`${small} w-fit`} onClick={() => setCredits((l) => [...l, { label: { es: '', en: '' }, value: '' }])}>
          Añadir crédito
        </button>
      </fieldset>

      <fieldset className="grid gap-4 border border-line p-4" aria-describedby={viewErr ? 'pf-views-err' : undefined}>
        <legend className={`${label} px-2`}>Galería</legend>
        <div className="flex flex-wrap gap-x-6 gap-y-2">
          {VIEW_IDS.map((v) => (
            <label key={v} className="flex min-h-11 items-center gap-2">
              <input
                type="checkbox"
                name="enabledViews"
                value={v}
                checked={enabled.includes(v)}
                onChange={(e) => setEnabled((l) => (e.target.checked ? [...l, v] : l.filter((x) => x !== v)))}
              />
              {VIEW_LABEL[v].es}
            </label>
          ))}
        </div>
        <div className="grid gap-1">
          <label htmlFor="pf-default-view" className={label}>
            Vista por defecto
          </label>
          <select
            id="pf-default-view"
            name="defaultView"
            defaultValue={val('defaultView', project?.gallery.defaultView ?? 'grid')}
            aria-invalid={viewErr ? true : undefined}
            aria-describedby={viewErr ? 'pf-views-err' : undefined}
            className={field}
          >
            {VIEW_IDS.map((v) => (
              <option key={v} value={v}>
                {VIEW_LABEL[v].es}
              </option>
            ))}
          </select>
        </div>
        {viewErr && (
          <p id="pf-views-err" className="font-mono text-sm text-accent">
            {viewErr}
          </p>
        )}
      </fieldset>

      <div className="flex flex-wrap gap-8">
        <div className="grid">
          <label className="flex min-h-11 items-center gap-2">
            <input type="checkbox" name="featured" aria-describedby="pf-featured-help" defaultChecked={checked('featured', project?.featured)} />
            Destacado
          </label>
          <p id="pf-featured-help" className="max-w-xs font-mono text-xs text-muted">
            Aparece en «Proyectos destacados» del inicio si esa sección no tiene una selección propia
          </p>
        </div>
        <div className="grid">
          <label className="flex min-h-11 items-center gap-2">
            <input
              type="checkbox"
              name="published"
              defaultChecked={checked('published', project?.published)}
              aria-invalid={errors.published ? true : undefined}
              aria-describedby={errors.published ? 'pf-pub-err' : undefined}
            />
            Publicado
          </label>
          {errors.published && (
            <p id="pf-pub-err" className="font-mono text-sm text-accent">
              {err('published')}
            </p>
          )}
        </div>
      </div>

      <button
        type="submit"
        disabled={pending}
        className="inline-flex min-h-12 w-fit items-center border border-text px-6 font-mono text-sm uppercase tracking-widest transition-colors hover:border-accent hover:bg-accent hover:text-bg disabled:opacity-60"
      >
        {pending ? 'Guardando…' : 'Guardar proyecto'}
      </button>
    </form>
  )
}

export function ProjectForm({
  project,
  action,
}: {
  project?: AdminProject
  action: (prev: SaveProjectState, formData: FormData) => Promise<SaveProjectState>
}) {
  const [state, run, pending] = useActionState(action, null)
  const router = useRouter()
  // Un proyecto recién creado pasa a su página de edición.
  useEffect(() => {
    if (!project && state?.ok) router.replace(`/admin/proyectos/${state.id}`)
  }, [project, state, router])
  // Cada respuesta remonta el formulario para que los campos tomen los valores devueltos.
  const [seen, setSeen] = useState(state)
  const [version, setVersion] = useState(0)
  if (state !== seen) {
    setSeen(state)
    setVersion((n) => n + 1)
  }
  return <ProjectFormView key={version} project={project} state={state} pending={pending} action={run} />
}
