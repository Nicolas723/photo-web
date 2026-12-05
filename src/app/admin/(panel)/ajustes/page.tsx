import { Suspense } from 'react'
import { connection } from 'next/server'
import { GalleryLimitForm, SettingsEditor } from '@/components/admin/SettingsEditor'
import type { Lt } from '@/components/admin/text-form'
import { getAdminDb } from '@/server/admin/dal'
import { readDraftRevision } from '@/server/admin/drafts'
import { fetchSettings } from '@/server/content/queries'
import { hasBackend } from '@/server/env'

const lt = (v: { es: string; en?: string | null }): Lt => ({ es: v.es, en: v.en ?? '' })

async function Editors() {
  await connection()
  if (!hasBackend()) return <p className="font-mono text-sm text-muted">Sin backend: no se pueden editar los ajustes.</p>
  const { db } = await getAdminDb() // verifica admin aquí: el layout no protege este segmento
  let data
  try {
    data = await Promise.all([
      fetchSettings(db, 'draft'),
      readDraftRevision(db),
      db.from('site_settings').select('gallery_photo_limit').eq('id', 1).maybeSingle().then(({ data, error }) => {
        if (error) throw new Error(error.message)
        return (data as { gallery_photo_limit: number } | null)?.gallery_photo_limit ?? 50
      }),
    ])
  } catch {
    return (
      <p role="alert" className="font-mono text-sm text-accent">
        No se pudieron leer los ajustes. Recarga en unos minutos.
      </p>
    )
  }
  {
    const [s, rev, limit] = data
    return (
      <>
        <SettingsEditor
          key={rev}
          initial={{
            siteName: s.siteName,
            enabledLocales: s.enabledLocales,
            nav: { work: lt(s.nav.work), about: lt(s.nav.about), contact: lt(s.nav.contact), cta: lt(s.nav.cta) },
            footer: { tagline: lt(s.footer.tagline), email: s.footer.email, phone: s.footer.phone ?? '', location: lt(s.footer.location) },
            social: s.social,
          }}
        />
        <GalleryLimitForm initial={limit} />
      </>
    )
  }
}

export default function SettingsPage() {
  return (
    <div className="grid gap-12">
      <h1 className="text-[clamp(2rem,5vw,3rem)] font-semibold tracking-tight">Ajustes</h1>
      <Suspense fallback={<p className="font-mono text-sm text-muted">Cargando…</p>}>
        <Editors />
      </Suspense>
    </div>
  )
}
