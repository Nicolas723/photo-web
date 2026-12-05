import { Suspense } from 'react'
import { connection } from 'next/server'
import { UsageLimitsForm } from '@/components/admin/UsageLimitsForm'
import { UsageMeter } from '@/components/admin/UsageMeter'
import { hasBackend } from '@/server/env'
import { getUsage } from '@/server/media/usage'
import { getAdminDb } from '@/server/admin/dal'
import { sweepAbandonedUploads } from '@/server/admin/sweep'
import { r2Storage } from '@/server/media/storage'
import { updateUsageLimits } from '@/server/admin/usage-actions'

const GB = 1024 ** 3

async function Usage() {
  await connection()
  if (!hasBackend()) return <p className="font-mono text-sm text-muted">Sin backend: no hay datos de uso.</p>
  const { db } = await getAdminDb() // verifica admin aquí: el layout no protege este segmento
  try {
    await sweepAbandonedUploads(db, r2Storage) // limpia subidas abandonadas antes de medir el uso
  } catch (e) {
    console.error('[admin] limpieza de subidas abandonadas falló', e instanceof Error ? e.message : e)
  }
  let usage
  try {
    usage = await getUsage(db)
  } catch {
    return (
      <p role="alert" className="font-mono text-sm text-accent">
        No se pudo leer el uso. Recarga en unos minutos.
      </p>
    )
  }
  return (
    <>
      <UsageMeter usage={usage} />
      <UsageLimitsForm
        action={updateUsageLimits}
        storageGb={(Math.round((usage.limitBytes / GB) * 100) / 100).toLocaleString('es-ES', { maximumFractionDigits: 2, useGrouping: false })}
        writeOps={usage.writeOpsLimit}
      />
    </>
  )
}

export default function AdminHomePage() {
  return (
    <div className="grid max-w-2xl gap-8">
      <h1 className="text-[clamp(2rem,5vw,3rem)] font-semibold tracking-tight">Resumen</h1>
      <Suspense fallback={<p className="font-mono text-sm text-muted">Cargando…</p>}>
        <Usage />
      </Suspense>
    </div>
  )
}
