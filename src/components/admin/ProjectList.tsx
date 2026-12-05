'use client'

import { useEffect, useRef, useState, useTransition } from 'react'
import Link from 'next/link'
import { CATEGORY_LABEL } from '@/content/model'
import type { AdminProject } from '@/server/admin/projects'
import { deleteProject, reorderProjects, toggleFeatured, togglePublished, type SimpleResult } from '@/app/admin/(panel)/proyectos/actions'
import { ERROR_COPY } from './ProjectForm'
import { SortableList } from './SortableList'

const small =
  'inline-flex min-h-11 items-center border border-line px-3 font-mono text-xs uppercase tracking-widest transition-colors hover:border-accent hover:text-accent'

type Props = {
  projects: AdminProject[]
  onReorder?: (ids: string[]) => Promise<SimpleResult>
  onPublish?: (id: string, v: boolean) => Promise<SimpleResult>
  onFeature?: (id: string, v: boolean) => Promise<SimpleResult>
  onDelete?: (id: string) => Promise<SimpleResult>
  confirmFn?: (message: string) => boolean
  debounceMs?: number
}

export function ProjectList({
  projects: initial,
  onReorder = reorderProjects,
  onPublish = togglePublished,
  onFeature = toggleFeatured,
  onDelete = deleteProject,
  confirmFn = (m) => window.confirm(m),
  debounceMs = 600,
}: Props) {
  const [projects, setProjects] = useState(initial)
  const [status, setStatus] = useState('')
  const [error, setError] = useState('')
  const [, start] = useTransition()
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const root = useRef<HTMLDivElement>(null)
  const focusAt = useRef<number | null>(null)

  // Tras borrar una fila el foco pasa a la siguiente (o a la anterior, o al mensaje si no queda ninguna).
  useEffect(() => {
    const at = focusAt.current
    if (at === null) return
    focusAt.current = null
    const rows = root.current?.querySelectorAll<HTMLElement>('[data-row-focus]')
    ;(rows?.[Math.min(at, (rows?.length ?? 1) - 1)] ?? root.current)?.focus()
  }, [projects])

  const fail = (r: SimpleResult) => setError(r.ok ? '' : (ERROR_COPY[r.error] ?? ERROR_COPY.failed))

  function reorder(ids: string[]) {
    setProjects((list) => ids.map((id) => list.find((p) => p.id === id)!))
    setStatus('')
    clearTimeout(timer.current)
    timer.current = setTimeout(() => {
      start(async () => {
        const r = await onReorder(ids)
        fail(r)
        if (r.ok) setStatus('Orden guardado')
      })
    }, debounceMs)
  }
  function patch(id: string, p: Partial<AdminProject>) {
    setProjects((list) => list.map((x) => (x.id === id ? { ...x, ...p } : x)))
  }
  function publish(p: AdminProject) {
    start(async () => {
      const r = await onPublish(p.id, !p.published)
      fail(r)
      if (r.ok) patch(p.id, { published: !p.published })
    })
  }
  function feature(p: AdminProject) {
    start(async () => {
      const r = await onFeature(p.id, !p.featured)
      fail(r)
      if (r.ok) patch(p.id, { featured: !p.featured })
    })
  }
  function remove(p: AdminProject) {
    if (!confirmFn(`¿Borrar «${p.title.es}»? Sus fotos no se borran, pero el proyecto sí.`)) return
    start(async () => {
      const r = await onDelete(p.id)
      fail(r)
      if (r.ok) {
        focusAt.current = projects.findIndex((x) => x.id === p.id)
        setProjects((list) => list.filter((x) => x.id !== p.id))
      }
    })
  }

  if (projects.length === 0)
    return (
      <div ref={root} tabIndex={-1} className="outline-none">
        <p className="font-mono text-sm text-muted">Todavía no hay proyectos.</p>
      </div>
    )
  return (
    <div ref={root} tabIndex={-1} className="grid gap-4 outline-none">
      {error && (
        <p role="alert" className="font-mono text-sm text-accent">
          {error}
        </p>
      )}
      <p role="status" className="font-mono text-sm">
        {status}
      </p>
      <p className="font-mono text-xs text-muted">Destacar: Aparece en «Proyectos destacados» del inicio si esa sección no tiene una selección propia.</p>
      <SortableList
        label="Proyectos"
        items={projects}
        getId={(p) => p.id}
        getLabel={(p) => p.title.es}
        onReorder={reorder}
        renderItem={(p) => (
          <div className="flex flex-wrap items-center gap-3">
            <div className="min-w-0 flex-1">
              <Link href={`/admin/proyectos/${p.id}`} data-row-focus className="text-lg font-semibold tracking-tight hover:text-accent">
                {p.title.es}
              </Link>
              <p className="font-mono text-xs text-muted">
                {CATEGORY_LABEL[p.category].es} · {p.year} · {p.published ? 'Publicado' : 'Borrador'}
                {p.featured ? ' · Destacado' : ''}
              </p>
            </div>
            <button type="button" className={small} aria-label={`${p.published ? 'Despublicar' : 'Publicar'} ${p.title.es}`} onClick={() => publish(p)}>
              {p.published ? 'Despublicar' : 'Publicar'}
            </button>
            <button type="button" className={small} aria-label={`${p.featured ? 'Quitar destacado' : 'Destacar'} ${p.title.es}`} onClick={() => feature(p)}>
              {p.featured ? 'Quitar destacado' : 'Destacar'}
            </button>
            <button type="button" className={small} aria-label={`Borrar ${p.title.es}`} onClick={() => remove(p)}>
              Borrar
            </button>
          </div>
        )}
      />
    </div>
  )
}
