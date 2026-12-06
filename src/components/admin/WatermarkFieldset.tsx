'use client'

import { useEffect, useRef, useState, type RefObject } from 'react'
import { useRouter } from 'next/navigation'
import type { AdminGallery } from '@/server/admin/galleries'

const field =
  'w-full border-b border-line bg-transparent py-2 text-lg outline-none transition-colors focus-visible:border-accent aria-[invalid=true]:border-accent'
const label = 'font-mono text-[0.6875rem] uppercase tracking-widest text-muted'

const MAX_BYTES = 1_048_576

export type ConfirmWatermark = (
  galleryId: string,
  key: string,
  settings: { opacityPct: number; scalePct: number; position: 'center' | 'bottom-right' | 'tiled' },
) => Promise<{ ok: true; key: string } | { ok: false; error: string }>

const UPLOAD_ERRORS: Record<string, string> = {
  invalid: 'La imagen no es válida: sube un PNG de hasta 1 MB y 4000 px por lado.',
  'storage-limit': 'No queda espacio de almacenamiento para subir la imagen.',
  'ops-limit': 'Se alcanzó el límite mensual de operaciones de almacenamiento.',
  unauthorized: 'Sesión caducada. Entra de nuevo.',
  forbidden: 'No tienes permiso para hacer esto.',
  'not-found': 'La galería ya no existe. Recarga la página.',
}

type Props = {
  gallery?: AdminGallery
  val: (k: string, fallback: string | number | null | undefined) => string
  checked: (k: string, fallback: boolean | undefined) => boolean | undefined
  wmErr: boolean
  confirmWatermark?: ConfirmWatermark
  /** URL firmada y temporal de la imagen guardada (solo para el panel). */
  imageUrl?: string
  formRef: RefObject<HTMLFormElement | null>
}

export function WatermarkFieldset({ gallery, val, checked, wmErr, confirmWatermark, imageUrl, formRef }: Props) {
  const router = useRouter()
  const wm = gallery?.watermark
  const saved = wm?.enabled ? wm : undefined
  const savedImage = saved && 'kind' in saved && saved.kind === 'image' ? saved : undefined
  const canImage = !!gallery && !!confirmWatermark

  const [kind, setKind] = useState<'text' | 'image'>(() => {
    const v = val('wmKind', savedImage ? 'image' : 'text')
    return v === 'image' && canImage ? 'image' : 'text'
  })
  const [key, setKey] = useState(() => val('wmKey', savedImage?.key ?? ''))
  const [preview, setPreview] = useState<string | undefined>(imageUrl)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null)
  const objectUrl = useRef<string | null>(null)
  const fileInput = useRef<HTMLInputElement>(null)

  useEffect(
    () => () => {
      if (objectUrl.current) URL.revokeObjectURL(objectUrl.current)
    },
    [],
  )

  const readNumber = (name: string, fallback: number) => {
    const raw = formRef.current?.elements.namedItem(name)
    const n = Number(String((raw as HTMLInputElement | null)?.value ?? '').replace(',', '.'))
    return Number.isFinite(n) && n > 0 ? n : fallback
  }

  async function upload(file: File) {
    setMessage(null)
    if (!gallery || !confirmWatermark) return
    if (file.type !== 'image/png') return setMessage({ ok: false, text: 'El archivo debe ser un PNG.' })
    if (file.size > MAX_BYTES) return setMessage({ ok: false, text: 'La imagen pesa más de 1 MB.' })
    setBusy(true)
    try {
      const presign = await fetch(`/api/admin/galleries/${gallery.id}/watermark-image`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ bytes: file.size, contentType: 'image/png' }),
      })
      const body = (await presign.json().catch(() => ({}))) as { uploadUrl?: string; key?: string; error?: string }
      if (!presign.ok || !body.uploadUrl || !body.key) {
        return setMessage({ ok: false, text: UPLOAD_ERRORS[body.error ?? ''] ?? 'No se pudo subir la imagen. Inténtalo de nuevo.' })
      }
      const put = await fetch(body.uploadUrl, { method: 'PUT', headers: { 'Content-Type': 'image/png' }, body: file })
      if (!put.ok) return setMessage({ ok: false, text: 'No se pudo subir la imagen. Inténtalo de nuevo.' })
      const position = ((formRef.current?.elements.namedItem('wmPosition') as HTMLSelectElement | null)?.value ?? 'center') as 'center' | 'bottom-right' | 'tiled'
      const r = await confirmWatermark(gallery.id, body.key, {
        opacityPct: readNumber('wmOpacity', 40),
        scalePct: readNumber('wmScale', 30),
        position,
      })
      if (!r.ok) return setMessage({ ok: false, text: UPLOAD_ERRORS[r.error] ?? 'No se pudo guardar la imagen.' })
      if (objectUrl.current) URL.revokeObjectURL(objectUrl.current)
      objectUrl.current = URL.createObjectURL(file)
      setPreview(objectUrl.current)
      setKey(r.key)
      setMessage({ ok: true, text: 'Imagen guardada. Regenera las previsualizaciones para aplicarla.' })
      router.refresh() // actualiza el aviso de previsualizaciones desactualizadas
    } catch {
      setMessage({ ok: false, text: 'No se pudo subir la imagen. Inténtalo de nuevo.' })
    } finally {
      setBusy(false)
      if (fileInput.current) fileInput.current.value = ''
    }
  }

  const isImage = kind === 'image'
  // La opacidad de imagen llega a 80 % y la de texto a 60 %: al pasar a texto se acota para no dejar un valor inválido.
  function changeKind(next: 'text' | 'image') {
    setKind(next)
    const input = formRef.current?.elements.namedItem('wmOpacity')
    if (next === 'text' && input instanceof HTMLInputElement && Number(input.value.replace(',', '.')) > 60) input.value = '60'
  }
  const err = wmErr ? 'gf-wm-err' : undefined

  return (
    <fieldset className="grid gap-4 border border-line p-4" aria-describedby={err}>
      <legend className={`${label} px-2`}>Marca de agua (solo en las previsualizaciones)</legend>
      <label className="flex min-h-11 items-center gap-2">
        <input type="checkbox" name="wmEnabled" defaultChecked={checked('wmEnabled', wm?.enabled)} />
        Activar marca de agua
      </label>

      <div className="grid gap-1 md:w-1/3">
        <label htmlFor="gf-wm-kind" className={label}>
          Tipo
        </label>
        <select id="gf-wm-kind" name="wmKind" value={kind} onChange={(e) => changeKind(e.target.value === 'image' ? 'image' : 'text')} className={field}>
          <option value="text">Texto</option>
          {canImage && <option value="image">Imagen</option>}
        </select>
        {!gallery && <p className="font-mono text-xs text-muted">La marca con imagen se puede añadir después de crear la galería.</p>}
      </div>

      {isImage && (
        <div className="grid gap-3">
          <input type="hidden" name="wmKey" value={key} />
          <div className="flex flex-wrap items-center gap-4">
            <div className="grid gap-1">
              <label htmlFor="gf-wm-file" className={label}>
                Imagen de la marca (PNG, máx. 1 MB)
              </label>
              <input
                ref={fileInput}
                id="gf-wm-file"
                type="file"
                accept="image/png"
                disabled={busy}
                aria-describedby="gf-wm-file-help"
                onChange={(e) => {
                  const f = e.target.files?.[0]
                  if (f) void upload(f)
                }}
                className="min-h-11 py-2 text-sm"
              />
              <p id="gf-wm-file-help" className="font-mono text-xs text-muted">
                Se recomienda un PNG con transparencia (logotipo o firma). Hasta 4000 px por lado.
              </p>
            </div>
            {preview && (
              // Fondo ajedrezado: deja ver la transparencia del PNG.
              <div className="grid size-24 place-items-center border border-line bg-[repeating-conic-gradient(#ccc_0_25%,#fff_0_50%)] bg-[length:16px_16px]">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={preview} alt="Vista previa de la imagen de la marca de agua" className="max-h-full max-w-full object-contain" />
              </div>
            )}
          </div>
          {busy && (
            <p role="status" className="font-mono text-sm">
              Subiendo imagen…
            </p>
          )}
          {message && (
            <p role={message.ok ? 'status' : 'alert'} className={`font-mono text-sm ${message.ok ? '' : 'text-accent'}`}>
              {message.text}
            </p>
          )}
        </div>
      )}

      <div className="grid gap-6 md:grid-cols-3">
        {isImage ? (
          <div className="grid gap-1">
            <label htmlFor="gf-wm-scale" className={label}>
              Tamaño (10–60 % del ancho)
            </label>
            <input
              id="gf-wm-scale"
              name="wmScale"
              inputMode="decimal"
              defaultValue={val('wmScale', savedImage ? Math.round(savedImage.scale * 100) : 30)}
              aria-invalid={wmErr ? true : undefined}
              aria-describedby={err}
              className={field}
            />
          </div>
        ) : (
          <div className="grid gap-1">
            <label htmlFor="gf-wm-text" className={label}>
              Texto
            </label>
            <input
              id="gf-wm-text"
              name="wmText"
              maxLength={60}
              defaultValue={val('wmText', saved && 'text' in saved ? saved.text : '')}
              aria-invalid={wmErr ? true : undefined}
              aria-describedby={err}
              className={field}
            />
          </div>
        )}
        <div className="grid gap-1">
          <label htmlFor="gf-wm-opacity" className={label}>
            {isImage ? 'Opacidad (10–80 %)' : 'Opacidad (10–60 %)'}
          </label>
          <input
            id="gf-wm-opacity"
            name="wmOpacity"
            inputMode="decimal"
            defaultValue={val('wmOpacity', saved ? Math.round(saved.opacity * 100) : 30)}
            aria-invalid={wmErr ? true : undefined}
            aria-describedby={err}
            className={field}
          />
        </div>
        <div className="grid gap-1">
          <label htmlFor="gf-wm-pos" className={label}>
            Posición
          </label>
          <select id="gf-wm-pos" name="wmPosition" defaultValue={val('wmPosition', saved ? saved.position : 'center')} className={field}>
            <option value="center">Centro</option>
            <option value="bottom-right">Esquina inferior derecha</option>
            <option value="tiled">En mosaico</option>
          </select>
        </div>
      </div>
      {wmErr && (
        <p id="gf-wm-err" className="font-mono text-sm text-accent">
          {isImage
            ? 'Con la marca activada hace falta subir la imagen, un tamaño entre 10 y 60 y una opacidad entre 10 y 80.'
            : 'Con la marca activada hace falta un texto (hasta 60 caracteres) y una opacidad entre 10 y 60.'}
        </p>
      )}
    </fieldset>
  )
}
