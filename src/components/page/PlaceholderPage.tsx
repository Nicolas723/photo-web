import { Scene } from '@/components/theme/Scene'
import type { SceneName } from '@/theme/types'

/** Página base de la Fase 1; el contenido real llega en la Fase 2. */
export function PlaceholderPage({ scene, meta, title, text }: { scene: SceneName; meta: string; title: string; text: string }) {
  return (
    <main>
      <Scene name={scene} className="flex min-h-[80dvh] items-end pb-20 pt-40">
        <div className="container-site w-full">
          <p className="font-mono text-xs tracking-widest text-accent">{meta}</p>
          <h1 tabIndex={-1} className="display mt-4 text-[clamp(3.5rem,14vw,11rem)] outline-none">
            {title}
          </h1>
          <p className="mt-6 max-w-prose text-muted">{text}</p>
        </div>
      </Scene>
    </main>
  )
}
