import { Suspense } from 'react'
import { connection } from 'next/server'
import { AboutEditor, type AboutInitial } from '@/components/admin/AboutEditor'
import { ContactEditor } from '@/components/admin/ContactEditor'
import type { Lt } from '@/components/admin/text-form'
import { getAdminDb } from '@/server/admin/dal'
import { readDraftRevision } from '@/server/admin/drafts'
import { readStoredPortrait } from '@/server/admin/home'
import { listPickerPhotos } from '@/server/admin/photo-picker'
import { fetchAbout, fetchContact } from '@/server/content/queries'
import { hasBackend } from '@/server/env'

const lt = (v: { es: string; en?: string | null }): Lt => ({ es: v.es, en: v.en ?? '' })

async function Editors() {
  await connection()
  if (!hasBackend()) return <p className="font-mono text-sm text-muted">Sin backend: no se pueden editar los textos.</p>
  const { db } = await getAdminDb() // verifica admin aquí: el layout no protege este segmento
  const mediaBaseUrl = (process.env.NEXT_PUBLIC_MEDIA_BASE_URL ?? '').replace(/\/+$/, '')
  let data
  try {
    data = await Promise.all([fetchAbout(db, mediaBaseUrl, 'draft'), fetchContact(db, 'draft'), listPickerPhotos(db), readDraftRevision(db), readStoredPortrait(db)])
  } catch {
    return (
      <p role="alert" className="font-mono text-sm text-accent">
        No se pudieron leer los textos. Recarga en unos minutos.
      </p>
    )
  }
  {
    const [about, contact, photos, rev, portrait] = data
    const aboutInitial: AboutInitial = {
      scene: about.scene,
      title: lt(about.title),
      intro: lt(about.intro),
      body: about.body.map(lt),
      facts: about.facts.map((f) => ({ label: lt(f.label), value: lt(f.value) })),
      portrait, // referencia guardada tal cual: guardar nunca la pierde
    }
    return (
      <>
        <section aria-labelledby="about-title" className="grid gap-6">
          <h2 id="about-title" className="text-2xl font-semibold tracking-tight">
            Sobre mí
          </h2>
          <AboutEditor key={`a-${rev}`} initial={aboutInitial} photos={photos} mediaBaseUrl={mediaBaseUrl} />
        </section>
        <section aria-labelledby="contact-title" className="grid gap-6">
          <h2 id="contact-title" className="text-2xl font-semibold tracking-tight">
            Contacto
          </h2>
          <ContactEditor key={`c-${rev}`} initial={{ scene: contact.scene, title: lt(contact.title), intro: lt(contact.intro), projectTypes: contact.projectTypes.map(lt) }} />
        </section>
      </>
    )
  }
}

export default function TextsPage() {
  return (
    <div className="grid gap-12">
      <h1 className="text-[clamp(2rem,5vw,3rem)] font-semibold tracking-tight">Textos</h1>
      <Suspense fallback={<p className="font-mono text-sm text-muted">Cargando…</p>}>
        <Editors />
      </Suspense>
    </div>
  )
}
