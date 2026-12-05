import type { UsageSnapshot } from '@/server/media/usage'

const GB = 1024 ** 3
const WARN_AT = 0.8
const CLOUDFLARE_URL = 'https://dash.cloudflare.com/?to=/:account/r2/overview'

const gb = (bytes: number) => (bytes / GB).toLocaleString('de-DE', { maximumFractionDigits: 1 })
const int = (n: number) => n.toLocaleString('de-DE')
const ratio = (used: number, limit: number) => (limit > 0 ? used / limit : 1)

function Bar({ label, value, max, text }: { label: string; value: number; max: number; text: string }) {
  const pct = Math.min(100, Math.round(ratio(value, max) * 100))
  const hot = ratio(value, max) >= WARN_AT
  return (
    <div className="grid gap-2">
      <div className="flex items-baseline justify-between gap-4">
        <span className="font-mono text-[0.6875rem] uppercase tracking-widest text-muted">{label}</span>
        <span className="font-mono text-sm">{text}</span>
      </div>
      <div
        role="meter"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={max}
        aria-valuenow={Math.min(value, max)}
        aria-valuetext={text}
        className="h-2 w-full bg-line"
      >
        <div className={`h-full ${hot ? 'bg-accent' : 'bg-text'}`} style={{ width: `${pct}%` }} />
      </div>
    </div>
  )
}

/** Medidor de uso del plan gratuito: almacenamiento y escrituras del mes. */
export function UsageMeter({ usage }: { usage: UsageSnapshot }) {
  const worst = Math.max(ratio(usage.usedBytes, usage.limitBytes), ratio(usage.writeOps, usage.writeOpsLimit))
  const warn = worst >= WARN_AT
  const blocked = worst >= 1
  return (
    <section aria-labelledby="usage-title" className="grid gap-6 border border-line p-6">
      <h2 id="usage-title" className="text-xl font-semibold tracking-tight">
        Uso del plan
      </h2>
      {warn && (
        <p role="status" className="border-l-2 border-accent pl-3 font-mono text-sm text-accent">
          {blocked ? 'Has llegado al límite: las subidas están bloqueadas' : 'Estás cerca de un límite del plan gratuito.'}
        </p>
      )}
      <Bar
        label="Almacenamiento"
        value={usage.usedBytes}
        max={usage.limitBytes}
        text={`${gb(usage.usedBytes)} GB de ${gb(usage.limitBytes)} GB`}
      />
      <Bar
        label="Escrituras"
        value={usage.writeOps}
        max={usage.writeOpsLimit}
        text={`${int(usage.writeOps)} de ${int(usage.writeOpsLimit)} escrituras este mes`}
      />
      <p className="text-sm text-muted">
        Al llegar a cualquiera de los límites se bloquean las subidas de fotos. El sitio público sigue funcionando y
        el contador de escrituras vuelve a cero cada mes.
      </p>
      <a
        href={CLOUDFLARE_URL}
        target="_blank"
        rel="noopener noreferrer"
        className="w-fit font-mono text-sm underline underline-offset-4 hover:text-accent"
      >
        Revisar lecturas en Cloudflare ↗
      </a>
    </section>
  )
}
