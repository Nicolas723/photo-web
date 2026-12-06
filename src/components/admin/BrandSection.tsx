'use client'

import { useState } from 'react'
import type { FinalizeBrandActionResult } from '@/app/admin/(panel)/tema/actions'
import type { ThemeTokens } from '@/theme/types'

type Brand = ThemeTokens['brand']
type Kind = 'logo' | 'logoLight' | 'favicon'
export type FinalizeBrand = (kind: Kind, key: string) => Promise<FinalizeBrandActionResult>

const MAX_BYTES = 1_048_576
const label = 'font-mono text-[0.6875rem] uppercase tracking-widest text-muted'
const button =
  'inline-flex min-h-11 items-center border border-line px-4 font-mono text-xs uppercase tracking-widest transition-colors hover:border-accent hover:text-accent disabled:cursor-not-allowed disabled:opacity-60'

const ACCEPT: Record<Kind, string[]> = {
  logo: ['image/png', 'image/webp', 'image/svg+xml'],
  logoLight: ['image/png', 'image/webp', 'image/svg+xml'],
  favicon: ['image/png'],
}
const PRESIGN_ERRORS: Record<string, string> = {
  'storage-limit': 'No queda espacio de almacenamiento para subir el archivo.',
  'ops-limit': 'Se alcanzó el límite mensual de operaciones de almacenamiento.',
  unauthorized: 'Sesión caducada. Entra de nuevo.',
}

function Upload({ kind, title, help, busy, onFile }: { kind: Kind; title: string; help: string; busy: boolean; onFile: (kind: Kind, f: File) => void }) {
  const id = `brand-${kind}`
  return (
    <div className="grid gap-1">
      <label htmlFor={id} className={label}>
        {title}
      </label>
      <input
        id={id}
        type="file"
        accept={ACCEPT[kind].join(',')}
        disabled={busy}
        aria-describedby={`${id}-help`}
        onChange={(e) => {
          const f = e.target.files?.[0]
          if (f) onFile(kind, f)
          e.target.value = ''
        }}
        className="min-h-11 py-2 text-sm"
      />
      <p id={`${id}-help`} className="font-mono text-xs text-muted">
        {help}
      </p>
    </div>
  )
}

/** Un logo mostrado sobre las dos escenas, para ver cómo se lee en cada una. */
function ScenePair({ src, name }: { src: string; name: string }) {
  return (
    <div className="grid grid-cols-2 gap-2">
      {(['grafito', 'papel'] as const).map((scene) => (
        <div key={scene} data-scene={scene} className="grid h-16 place-items-center border border-line px-2">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={src} alt={`${name} sobre ${scene === 'grafito' ? 'Grafito (oscuro)' : 'Papel (claro)'}`} className="max-h-10 w-auto max-w-full object-contain" />
        </div>
      ))}
    </div>
  )
}

export function BrandSection({ brand, onChange, onFinalize }: { brand: Brand; onChange: (b: Brand) => void; onFinalize?: FinalizeBrand }) {
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null)

  async function upload(kind: Kind, file: File) {
    setMessage(null)
    if (!onFinalize) return
    if (!ACCEPT[kind].includes(file.type)) {
      return setMessage({ ok: false, text: kind === 'favicon' ? 'El favicon debe ser un PNG.' : 'El logo debe ser PNG, WebP o SVG.' })
    }
    if (file.size > MAX_BYTES) return setMessage({ ok: false, text: 'El archivo pesa más de 1 MB.' })
    setBusy(true)
    try {
      const presign = await fetch('/api/admin/brand', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ kind, contentType: file.type, bytes: file.size }),
      })
      const body = (await presign.json().catch(() => ({}))) as { uploadUrl?: string; key?: string; cacheControl?: string; error?: string }
      if (!presign.ok || !body.uploadUrl || !body.key) {
        return setMessage({ ok: false, text: PRESIGN_ERRORS[body.error ?? ''] ?? 'No se pudo subir el archivo. Inténtalo de nuevo.' })
      }
      const headers: Record<string, string> = { 'Content-Type': file.type }
      if (body.cacheControl) headers['Cache-Control'] = body.cacheControl
      const put = await fetch(body.uploadUrl, { method: 'PUT', headers, body: file })
      if (!put.ok) return setMessage({ ok: false, text: 'No se pudo subir el archivo. Inténtalo de nuevo.' })
      const r = await onFinalize(kind, body.key)
      if (!r.ok) return setMessage({ ok: false, text: r.error })
      if ('favicon' in r.urls) onChange({ ...brand, favicon: r.urls.favicon })
      else if (kind === 'logo') onChange({ ...brand, logoUrl: r.urls.logo, logoWidth: r.urls.width ?? null })
      else onChange({ ...brand, logoLightUrl: r.urls.logo, logoLightWidth: r.urls.width ?? null })
      setMessage({ ok: true, text: 'Archivo subido. Guarda el borrador para conservarlo.' })
    } catch {
      setMessage({ ok: false, text: 'No se pudo subir el archivo. Inténtalo de nuevo.' })
    } finally {
      setBusy(false)
    }
  }

  return (
    <fieldset className="grid gap-5 border border-line p-4">
      <legend className={`${label} px-2`}>Marca: logo y favicon</legend>

      <div className="grid gap-3">
        <Upload kind="logo" title="Logo para escena oscura" help="PNG, WebP o SVG, hasta 1 MB. Se guarda como imagen WebP." busy={busy} onFile={upload} />
        {brand.logoUrl && (
          <>
            <ScenePair src={brand.logoUrl} name="Logo" />
            <button type="button" className={button} onClick={() => onChange({ ...brand, logoUrl: null, logoWidth: null })}>
              Quitar logo oscuro
            </button>
          </>
        )}
      </div>

      <div className="grid gap-3">
        <Upload kind="logoLight" title="Logo para escena clara (opcional)" help="Si no lo subes, se usa el logo de la escena oscura." busy={busy} onFile={upload} />
        {brand.logoLightUrl && (
          <>
            <ScenePair src={brand.logoLightUrl} name="Logo claro" />
            <button type="button" className={button} onClick={() => onChange({ ...brand, logoLightUrl: null, logoLightWidth: null })}>
              Quitar logo claro
            </button>
          </>
        )}
      </div>

      <div className="grid gap-3">
        <Upload kind="favicon" title="Favicon" help="PNG cuadrado (o casi) de al menos 180 px, hasta 1 MB. Se generan 32, 180 y 512 px." busy={busy} onFile={upload} />
        {brand.favicon && (
          <>
            <div className="flex items-end gap-3">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={brand.favicon.s32} alt="Favicon 32 px" width={32} height={32} />
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={brand.favicon.s180} alt="Favicon 180 px" width={64} height={64} />
            </div>
            <button type="button" className={button} onClick={() => onChange({ ...brand, favicon: null })}>
              Quitar favicon
            </button>
          </>
        )}
      </div>

      {busy && (
        <p role="status" className="font-mono text-sm">
          Subiendo archivo…
        </p>
      )}
      {message && (
        <p role={message.ok ? 'status' : 'alert'} className={`font-mono text-sm ${message.ok ? '' : 'text-accent'}`}>
          {message.text}
        </p>
      )}
    </fieldset>
  )
}
