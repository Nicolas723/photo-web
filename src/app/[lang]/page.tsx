import { Scene } from '@/components/theme/Scene'

export default function Home() {
  return (
    <main>
      <Scene name="grafito" className="py-24">
        <div className="container-site">
          <p className="font-mono text-xs tracking-widest text-muted">EVT / 2026 / SANTIAGO / 48 FOTOS</p>
          <h1 className="display mt-4 text-[clamp(3rem,12vw,9rem)]">La noche de M&amp;J</h1>
          <p className="mt-6 max-w-prose text-muted">Escena Grafito — eventos e inspiración.</p>
        </div>
      </Scene>
      <Scene name="papel" className="py-24">
        <div className="container-site">
          <p className="font-mono text-xs tracking-widest text-accent">ARQ / 2026 / VALPARAÍSO</p>
          <h2 className="display mt-4 text-[clamp(3rem,10vw,7.5rem)]">Casa Ladera.</h2>
          <p className="mt-6 max-w-prose text-muted">Escena Papel — arquitectura.</p>
        </div>
      </Scene>
    </main>
  )
}
