'use client'

import { useLayoutEffect, useRef } from 'react'
import { CATEGORIES, type Category, type Project } from '@/content/model'
import type { Locale } from '@/i18n/config'
import { ensureGsap } from '@/lib/gsap'
import { availableTags, filterProjects, parseCategory } from '@/lib/projects/filter'
import { useSearchParam, writeSearchParams } from '@/lib/url-state'
import { useMotion } from '@/components/motion/MotionProvider'
import { ProjectCard } from '@/components/project/ProjectCard'
import { FilterBar } from './FilterBar'

const COPY = {
  es: { empty: 'Nada por aquí con ese filtro.', seeAll: 'Ver todo', count: (n: number) => `${n} ${n === 1 ? 'proyecto' : 'proyectos'}` },
  en: { empty: 'Nothing here with that filter.', seeAll: 'See all', count: (n: number) => `${n} ${n === 1 ? 'project' : 'projects'}` },
} as const

export function WorkArchive({ projects, locale }: { projects: Project[]; locale: Locale }) {
  const category = parseCategory(useSearchParam('categoria'))
  const tag = useSearchParam('etiqueta')
  const { scale } = useMotion()
  const grid = useRef<HTMLUListElement>(null)
  const flipState = useRef<ReturnType<ReturnType<typeof ensureGsap>['Flip']['getState']> | null>(null)
  const c = COPY[locale]

  const list = filterProjects(projects, { category, tag })
  const counts = Object.fromEntries([['all', projects.length], ...CATEGORIES.map((k) => [k, projects.filter((p) => p.category === k).length])]) as Record<
    Category | 'all',
    number
  >

  const update = (values: Record<string, string | null>) => {
    if (scale > 0 && grid.current) flipState.current = ensureGsap().Flip.getState(grid.current.querySelectorAll('[data-flip-id]'))
    writeSearchParams(values)
  }

  useLayoutEffect(() => {
    const state = flipState.current
    if (!state || !grid.current) return
    flipState.current = null
    const { Flip, gsap } = ensureGsap()
    Flip.from(state, {
      targets: grid.current.querySelectorAll('[data-flip-id]'),
      duration: 0.6 * scale,
      ease: 'power3.inOut',
      absolute: true,
      onEnter: (els) => gsap.fromTo(els, { opacity: 0, scale: 0.96 }, { opacity: 1, scale: 1, duration: 0.5 * scale }),
      onLeave: (els) => gsap.to(els, { opacity: 0, scale: 0.96, duration: 0.3 * scale }),
    })
  }, [category, tag, scale])

  return (
    <div className="flex flex-col gap-10">
      <div className="flex flex-wrap items-end justify-between gap-6">
        <FilterBar
          locale={locale}
          category={category}
          tag={tag}
          counts={counts}
          tags={availableTags(projects, category)}
          onCategory={(cat) => update({ categoria: cat, etiqueta: null })}
          onTag={(tg) => update({ etiqueta: tg })}
        />
        <p role="status" className="font-mono text-xs text-muted">
          {c.count(list.length)}
        </p>
      </div>
      {list.length === 0 ? (
        <div className="flex flex-col items-start gap-4 border-t border-line py-16">
          <p className="text-2xl font-semibold tracking-[-0.01em]">{c.empty}</p>
          <button
            type="button"
            onClick={() => update({ categoria: null, etiqueta: null })}
            className="inline-flex min-h-11 items-center border border-text px-6 font-mono text-xs uppercase tracking-widest transition-colors hover:bg-text hover:text-bg"
          >
            {c.seeAll}
          </button>
        </div>
      ) : (
        <ul ref={grid} className="grid gap-x-[calc(var(--space-unit)*1.5)] gap-y-[calc(var(--space-unit)*3)] sm:grid-cols-2 lg:grid-cols-3">
          {list.map((p, i) => (
            <li key={p.id}>
              <ProjectCard project={p} locale={locale} priority={i < 3} headingLevel="h2" />
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
