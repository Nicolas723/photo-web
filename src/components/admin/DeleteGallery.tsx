'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { deleteGallery } from '@/app/admin/(panel)/galerias/actions'

/** Borrado con confirmación: hay que escribir el nombre del cliente. */
export function DeleteGallery({ galleryId, clientName, onDelete = deleteGallery }: {
  galleryId: string
  clientName: string
  onDelete?: typeof deleteGallery
}) {
  const router = useRouter()
  const [typed, setTyped] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const match = typed.trim() === clientName.trim()
  async function run() {
    setBusy(true)
    setError('')
    const r = await onDelete(galleryId)
    if (r.ok) return router.replace('/admin/galerias')
    setBusy(false)
    setError('No se pudo borrar la galería. Inténtalo de nuevo.')
  }
  return (
    <section aria-labelledby="del-title" className="grid max-w-xl gap-3 border border-line p-4">
      <h2 id="del-title" className="text-xl font-semibold tracking-tight">
        Borrar galería
      </h2>
      <p className="text-sm text-muted">
        Se borran la galería, sus fotos (salvo las que se usen en otro sitio), las favoritas y la actividad. No se puede deshacer.
      </p>
      <div className="grid gap-1">
        <label htmlFor="del-confirm" className="font-mono text-[0.6875rem] uppercase tracking-widest text-muted">
          Escribe «{clientName}» para confirmar
        </label>
        <input id="del-confirm" value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" className="w-full border-b border-line bg-transparent py-2 outline-none focus-visible:border-accent" />
      </div>
      <button
        type="button"
        disabled={!match || busy}
        onClick={() => void run()}
        className="inline-flex min-h-11 w-fit items-center border border-line px-3 font-mono text-xs uppercase tracking-widest transition-colors hover:border-accent hover:text-accent disabled:opacity-50"
      >
        {busy ? 'Borrando…' : 'Borrar galería'}
      </button>
      {error && (
        <p role="alert" className="font-mono text-sm text-accent">
          {error}
        </p>
      )}
    </section>
  )
}
