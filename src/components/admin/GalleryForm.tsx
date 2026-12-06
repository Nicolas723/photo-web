'use client'

import { useActionState, useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { VIEW_IDS, VIEW_LABEL, type ViewId } from '@/content/model'
import type { SaveGalleryState } from '@/app/admin/(panel)/galerias/actions'
import { DOWNLOAD_FORMATS, MAX_PASSWORD, MIN_PASSWORD, type DownloadFormat } from '@/lib/admin/gallery-constants'
import { DEFAULT_DOWNLOAD_FORMATS, FORMAT_HINTS, FORMAT_LABELS } from '@/lib/gallery/formats'
import type { AdminGallery } from '@/server/admin/galleries'
import { AccessCodeDialog } from './GalleryAccess'

const field =
  'w-full border-b border-line bg-transparent py-2 text-lg outline-none transition-colors focus-visible:border-accent aria-[invalid=true]:border-accent'
const label = 'font-mono text-[0.6875rem] uppercase tracking-widest text-muted'

export const GALLERY_ERROR_COPY: Record<string, string> = {
  invalid: 'Revisa este campo.',
  'not-enabled': 'La vista por defecto debe estar habilitada.',
  'too-short': `La contraseña necesita al menos ${MIN_PASSWORD} caracteres.`,
  unauthorized: 'Sesión caducada. Entra de nuevo.',
  forbidden: 'No tienes permiso para hacer esto.',
  'not-found': 'La galería ya no existe. Recarga la página.',
  failed: 'No se pudo guardar. Inténtalo de nuevo.',
}
const msg = (code?: string) => (code ? (GALLERY_ERROR_COPY[code] ?? GALLERY_ERROR_COPY.invalid) : undefined)

type ViewProps = {
  gallery?: AdminGallery
  state: SaveGalleryState
  pending: boolean
  action: (formData: FormData) => void
}

export function GalleryFormView({ gallery, state, pending, action }: ViewProps) {
  const form = useRef<HTMLFormElement>(null)
  const errors = state && !state.ok ? state.errors : {}
  const sent = state?.values
  const val = (k: string, fallback: string | number | null | undefined): string => {
    if (!sent) return String(fallback ?? '')
    const v = sent[k]
    return typeof v === 'string' ? v : ''
  }
  const checked = (k: string, fallback: boolean | undefined) => (sent ? k in sent : fallback)
  const wm = gallery?.watermark
  const staleWarning = !!gallery && gallery.watermark.enabled && gallery.staleCount > 0
  const [enabledViews, setEnabledViews] = useState<ViewId[]>(() =>
    sent ? (([] as string[]).concat(sent.enabledViews ?? []) as ViewId[]) : (gallery?.gallery.enabledViews ?? ['grid']),
  )
  const [formats, setFormats] = useState<DownloadFormat[]>(() =>
    sent ? (([] as string[]).concat(sent.downloadFormats ?? []) as DownloadFormat[]) : (gallery?.downloadFormats ?? [...DEFAULT_DOWNLOAD_FORMATS]),
  )

  useEffect(() => {
    if (state && !state.ok) form.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus()
  }, [state])

  const err = (k: string) => msg(errors[k])
  const nameErr = err('clientName')
  const pwErr = err('customPassword')
  const viewErr = err('gallery.defaultView') ?? err('gallery.enabledViews')
  const fmtErr = err('downloadFormats')
  const wmErr = err('watermark')

  return (
    <form ref={form} action={action} noValidate className="grid max-w-3xl gap-8">
      {gallery && <input type="hidden" name="id" value={gallery.id} />}
      {state && !state.ok && (
        <p role="alert" className="font-mono text-sm text-accent">
          {err('form') ?? 'Revisa los campos marcados.'}
        </p>
      )}
      {state?.ok && !state.created && (
        <p role="status" className="font-mono text-sm">
          Galería guardada.
        </p>
      )}

      <div className="grid gap-1">
        <label htmlFor="gf-client" className={label}>
          Cliente
        </label>
        <input
          id="gf-client"
          name="clientName"
          required
          maxLength={120}
          defaultValue={val('clientName', gallery?.clientName)}
          aria-invalid={nameErr ? true : undefined}
          aria-describedby={nameErr ? 'gf-client-err' : undefined}
          className={field}
        />
        {nameErr && (
          <p id="gf-client-err" className="font-mono text-sm text-accent">
            {nameErr}
          </p>
        )}
      </div>

      <div className="grid gap-6 md:grid-cols-3">
        <div className="grid gap-1">
          <label htmlFor="gf-session" className={label}>
            Fecha de la sesión (opcional)
          </label>
          <input
            id="gf-session"
            name="sessionDate"
            type="date"
            defaultValue={val('sessionDate', gallery?.sessionDate)}
            aria-invalid={err('sessionDate') ? true : undefined}
            aria-describedby={err('sessionDate') ? 'gf-session-err' : undefined}
            className={field}
          />
          {err('sessionDate') && <p id="gf-session-err" className="font-mono text-sm text-accent">{err('sessionDate')}</p>}
        </div>
        <div className="grid gap-1">
          <label htmlFor="gf-expires" className={label}>
            Caduca el (opcional)
          </label>
          <input
            id="gf-expires"
            name="expiresOn"
            type="date"
            defaultValue={val('expiresOn', gallery?.expiresOn)}
            aria-invalid={err('expiresOn') ? true : undefined}
            aria-describedby={err('expiresOn') ? 'gf-expires-err' : undefined}
            className={field}
          />
          {err('expiresOn') && <p id="gf-expires-err" className="font-mono text-sm text-accent">{err('expiresOn')}</p>}
        </div>
        <div className="grid gap-1">
          <label htmlFor="gf-locale" className={label}>
            Idioma de la galería
          </label>
          <select id="gf-locale" name="locale" defaultValue={val('locale', gallery?.locale ?? 'es')} className={field}>
            <option value="es">Español</option>
            <option value="en">Inglés</option>
          </select>
        </div>
      </div>

      {!gallery && (
        <div className="grid gap-1">
          <label htmlFor="gf-password" className={label}>
            Contraseña propia (opcional)
          </label>
          <input
            id="gf-password"
            name="customPassword"
            type="password"
            autoComplete="new-password"
            maxLength={MAX_PASSWORD}
            aria-describedby={pwErr ? 'gf-password-err' : 'gf-password-help'}
            aria-invalid={pwErr ? true : undefined}
            className={field}
          />
          <p id="gf-password-help" className="font-mono text-xs text-muted">
            Entre {MIN_PASSWORD} y {MAX_PASSWORD} caracteres. Si la dejas vacía se genera un código y se te muestra una sola vez.
          </p>
          {pwErr && (
            <p id="gf-password-err" className="font-mono text-sm text-accent">
              {pwErr}
            </p>
          )}
        </div>
      )}

      <fieldset className="grid gap-4 border border-line p-4" aria-describedby={wmErr ? 'gf-wm-err' : undefined}>
        <legend className={`${label} px-2`}>Marca de agua (solo en las previsualizaciones)</legend>
        <label className="flex min-h-11 items-center gap-2">
          <input type="checkbox" name="wmEnabled" defaultChecked={checked('wmEnabled', wm?.enabled)} />
          Activar marca de agua
        </label>
        <div className="grid gap-6 md:grid-cols-3">
          <div className="grid gap-1">
            <label htmlFor="gf-wm-text" className={label}>
              Texto
            </label>
            <input id="gf-wm-text" name="wmText" maxLength={60} defaultValue={val('wmText', wm?.enabled && 'text' in wm ? wm.text : '')} aria-invalid={wmErr ? true : undefined} aria-describedby={wmErr ? 'gf-wm-err' : undefined} className={field} />
          </div>
          <div className="grid gap-1">
            <label htmlFor="gf-wm-opacity" className={label}>
              Opacidad (10–60 %)
            </label>
            <input
              id="gf-wm-opacity"
              name="wmOpacity"
              inputMode="decimal"
              defaultValue={val('wmOpacity', wm?.enabled ? Math.round(wm.opacity * 100) : 30)}
              aria-invalid={wmErr ? true : undefined}
              aria-describedby={wmErr ? 'gf-wm-err' : undefined}
              className={field}
            />
          </div>
          <div className="grid gap-1">
            <label htmlFor="gf-wm-pos" className={label}>
              Posición
            </label>
            <select id="gf-wm-pos" name="wmPosition" defaultValue={val('wmPosition', wm?.enabled ? wm.position : 'center')} className={field}>
              <option value="center">Centro</option>
              <option value="bottom-right">Esquina inferior derecha</option>
              <option value="tiled">En mosaico</option>
            </select>
          </div>
        </div>
        {wmErr && (
          <p id="gf-wm-err" className="font-mono text-sm text-accent">
            Con la marca activada hace falta un texto (hasta 60 caracteres) y una opacidad entre 10 y 60.
          </p>
        )}
      </fieldset>

      <fieldset className="grid gap-4 border border-line p-4" aria-describedby={viewErr ? 'gf-views-err' : undefined}>
        <legend className={`${label} px-2`}>Vistas de la galería</legend>
        <div className="flex flex-wrap gap-x-6 gap-y-2">
          {VIEW_IDS.map((v) => (
            <label key={v} className="flex min-h-11 items-center gap-2">
              <input
                type="checkbox"
                name="enabledViews"
                value={v}
                checked={enabledViews.includes(v)}
                onChange={(e) => setEnabledViews((l) => (e.target.checked ? [...l, v] : l.filter((x) => x !== v)))}
              />
              {VIEW_LABEL[v].es}
            </label>
          ))}
        </div>
        <div className="grid gap-1">
          <label htmlFor="gf-default-view" className={label}>
            Vista por defecto
          </label>
          <select id="gf-default-view" name="defaultView" defaultValue={val('defaultView', gallery?.gallery.defaultView ?? 'grid')} aria-invalid={viewErr ? true : undefined} aria-describedby={viewErr ? 'gf-views-err' : undefined} className={field}>
            {VIEW_IDS.map((v) => (
              <option key={v} value={v}>
                {VIEW_LABEL[v].es}
              </option>
            ))}
          </select>
        </div>
        {viewErr && (
          <p id="gf-views-err" className="font-mono text-sm text-accent">
            {viewErr}
          </p>
        )}
      </fieldset>

      <fieldset className="grid gap-4 border border-line p-4" aria-describedby={fmtErr ? 'gf-fmt-err' : undefined}>
        <legend className={`${label} px-2`}>Formatos de descarga</legend>
        <div className="flex flex-wrap gap-x-6 gap-y-2">
          {DOWNLOAD_FORMATS.map((f) => (
            <label key={f} className="flex min-h-11 items-center gap-2">
              <input
                type="checkbox"
                name="downloadFormats"
                value={f}
                checked={formats.includes(f)}
                onChange={(e) => setFormats((l) => (e.target.checked ? [...l, f] : l.filter((x) => x !== f)))}
              />
              <span>
                {FORMAT_LABELS[f].es}
                {FORMAT_HINTS[f] && <span className="text-muted"> ({FORMAT_HINTS[f]})</span>}
              </span>
            </label>
          ))}
        </div>
        {fmtErr && (
          <p id="gf-fmt-err" className="font-mono text-sm text-accent">
            Elige al menos un formato de descarga.
          </p>
        )}
      </fieldset>

      <div className="grid gap-1">
        <label className="flex min-h-11 w-fit items-center gap-2">
          <input type="checkbox" name="published" defaultChecked={checked('published', gallery?.published)} aria-describedby={staleWarning ? 'gf-stale' : undefined} />
          Publicada (el enlace funciona)
        </label>
        {staleWarning && (
          <p id="gf-stale" className="max-w-xl font-mono text-sm text-accent">
            Hay {gallery!.staleCount} {gallery!.staleCount === 1 ? 'foto' : 'fotos'} con la previsualización sin la marca de agua actual: el cliente podría verlas sin marca. Regenera las previsualizaciones antes de publicar.
          </p>
        )}
      </div>

      <button
        type="submit"
        disabled={pending}
        className="inline-flex min-h-12 w-fit items-center border border-text px-6 font-mono text-sm uppercase tracking-widest transition-colors hover:border-accent hover:bg-accent hover:text-bg disabled:opacity-60"
      >
        {pending ? 'Guardando…' : gallery ? 'Guardar galería' : 'Crear galería'}
      </button>
    </form>
  )
}

export function GalleryForm({
  gallery,
  action,
}: {
  gallery?: AdminGallery
  action: (prev: SaveGalleryState, formData: FormData) => Promise<SaveGalleryState>
}) {
  const router = useRouter()
  // El código de acceso vive solo aquí, hasta que se cierra el diálogo; nunca en el estado de la acción.
  const [code, setCode] = useState<string | null>(null)
  const [createdId, setCreatedId] = useState<string | null>(null)
  const wrapped = async (prev: SaveGalleryState, fd: FormData): Promise<SaveGalleryState> => {
    const r = await action(prev, fd)
    if (r?.ok) {
      if (r.created) {
        setCode(r.accessCode)
        setCreatedId(r.id)
      }
      // Recalcula las previsualizaciones desactualizadas (el aviso de regenerar sale de los datos del servidor).
      if (!r.created) router.refresh()
      return { ...r, accessCode: null }
    }
    return r
  }
  const [state, run, pending] = useActionState(wrapped, null)
  useEffect(() => {
    // Con contraseña propia no hay código que mostrar: se pasa directo a la galería.
    if (createdId && code === null) router.replace(`/admin/galerias/${createdId}`)
  }, [createdId, code, router])

  const [seen, setSeen] = useState(state)
  const [version, setVersion] = useState(0)
  if (state !== seen) {
    setSeen(state)
    setVersion((n) => n + 1)
  }
  return (
    <>
      <GalleryFormView key={version} gallery={gallery} state={state} pending={pending} action={run} />
      {code && <AccessCodeDialog code={code} onClose={() => setCode(null)} />}
    </>
  )
}
