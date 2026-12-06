'use client'

import { useEffect, useRef, useState, useTransition, type ReactNode } from 'react'
import type { SaveHomeResult } from '@/app/admin/(panel)/inicio/actions'
import { HOME_SECTION_TYPES, SECTION_LABEL, defaultSection, sectionProblems, summarize, type SectionType, type StoredSection } from '@/lib/admin/home-sections'
import type { PublishedProject } from '@/server/admin/home'
import type { PickerPhoto } from '@/server/admin/photo-picker'
import { PreviewFrame } from './PreviewFrame'
import { SortableList } from './SortableList'
import { FeaturedEditor } from './sections/FeaturedEditor'
import { HeroEditor } from './sections/HeroEditor'
import { CtaEditor, ManifestoEditor, MarqueeEditor, TextImageEditor } from './sections/TextSectionEditors'
import { field, labelCls, smallBtn, submitBtn } from './text-form'

type Props = {
  initial: StoredSection[]
  /** Secciones guardadas inválidas que se descartaron al leer (se pierden al guardar). */
  dropped?: number
  photos: PickerPhoto[]
  mediaBaseUrl: string
  projects: PublishedProject[]
  onSave: (sections: StoredSection[], confirmDrop?: boolean) => Promise<SaveHomeResult>
  previewPath?: string
}

/** Constructor del inicio: lista reordenable de secciones editables en línea y vista previa del sitio. */
export function HomeBuilder({ initial, dropped = 0, photos, mediaBaseUrl, projects, onSave, previewPath = '/' }: Props) {
  const [sections, setSections] = useState(initial)
  const [open, setOpen] = useState<string | null>(null)
  const [menu, setMenu] = useState(false)
  const [status, setStatus] = useState<{ ok: boolean; text: string } | null>(null)
  const [saves, setSaves] = useState(0)
  const [pending, start] = useTransition()
  const root = useRef<HTMLDivElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const focusId = useRef<string | null>(null)
  const focusIdx = useRef<number | null>(null)

  // Tras añadir, el foco va al botón de la cabecera de la sección nueva.
  // Tras quitar una sección el foco pasa a la siguiente (o la anterior); si no queda ninguna, a «Añadir sección».
  useEffect(() => {
    const at = focusIdx.current
    if (at === null) return
    focusIdx.current = null
    const toggles = root.current?.querySelectorAll<HTMLElement>('[data-section-toggle]')
    ;(toggles?.[Math.min(at, (toggles?.length ?? 1) - 1)] ?? trigger.current)?.focus()
  }, [sections])

  useEffect(() => {
    if (!focusId.current) return
    root.current?.querySelector<HTMLElement>(`[data-section-toggle="${focusId.current}"]`)?.focus()
    focusId.current = null
  }, [sections])

  const replace = (next: StoredSection) => setSections((list) => list.map((s) => (s.id === next.id ? next : s)))
  const add = (type: SectionType) => {
    const s = defaultSection(type, photos[0] && { photoId: photos[0].photoId, alt: { es: photos[0].alt.es, en: photos[0].alt.en ?? null } })
    setSections((list) => [...list, s])
    setOpen(s.id)
    setMenu(false)
    focusId.current = s.id
  }
  const reorder = (ids: string[]) => setSections((list) => ids.map((id) => list.find((s) => s.id === id)!))

  function save() {
    const problem = sections.map((s) => sectionProblems(s)).find(Boolean)
    if (problem) return setStatus({ ok: false, text: problem })
    let confirmDrop = false
    if (dropped > 0) {
      if (!window.confirm(`${dropped} sección(es) guardadas con datos no válidos se perderán. ¿Guardar de todos modos?`)) return
      confirmDrop = true
    }
    setStatus(null)
    start(async () => {
      const res = await onSave(sections, confirmDrop)
      if (res.ok) {
        setSaves((n) => n + 1)
        setStatus({ ok: true, text: 'Borrador guardado. Publícalo con la barra inferior.' })
      } else setStatus({ ok: false, text: res.error })
    })
  }

  function editor(s: StoredSection): ReactNode {
    const common = { photos, mediaBaseUrl, projects }
    switch (s.type) {
      case 'hero':
        return <HeroEditor section={s} onChange={replace} {...common} />
      case 'featured':
        return <FeaturedEditor section={s} onChange={replace} {...common} />
      case 'manifesto':
        return <ManifestoEditor section={s} onChange={replace} {...common} />
      case 'marquee':
        return <MarqueeEditor section={s} onChange={replace} {...common} />
      case 'textImage':
        return <TextImageEditor section={s} onChange={replace} {...common} />
      case 'cta':
        return <CtaEditor section={s} onChange={replace} {...common} />
    }
  }

  return (
    <div className="grid gap-8 xl:grid-cols-[minmax(0,40rem)_minmax(0,1fr)] [&>*]:min-w-0">
      <div ref={root} className="grid min-w-0 content-start grid-cols-[minmax(0,1fr)] gap-6">
        {dropped > 0 && (
          <p role="alert" className="border border-accent p-3 font-mono text-sm text-accent">
            Hay {dropped} secciones con datos no válidos que se perderán al guardar.
          </p>
        )}
        {sections.length === 0 && <p className="font-mono text-sm text-muted">El inicio no tiene secciones. Añade la primera.</p>}
        <SortableList
          label="Secciones del inicio"
          items={sections}
          getId={(s) => s.id}
          getLabel={(s) => `${SECTION_LABEL[s.type]} ${sections.indexOf(s) + 1}`}
          onReorder={reorder}
          renderItem={(s) => {
            const expanded = open === s.id
            return (
              <div className="grid grid-cols-[minmax(0,1fr)] gap-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <p data-testid="section-type" className="font-semibold">
                      {SECTION_LABEL[s.type]}
                    </p>
                    <p className="truncate font-mono text-xs text-muted">{summarize(s)}</p>
                  </div>
                  <div className="flex gap-1">
                    <button type="button" data-section-toggle={s.id} className={smallBtn} aria-expanded={expanded} aria-label={`${expanded ? 'Cerrar' : 'Editar'} ${SECTION_LABEL[s.type]} ${sections.indexOf(s) + 1}`} onClick={() => setOpen(expanded ? null : s.id)}>
                      {expanded ? 'Cerrar' : 'Editar'}
                    </button>
                    <button type="button" className={smallBtn} aria-label={`Quitar ${SECTION_LABEL[s.type]} ${sections.indexOf(s) + 1}`} onClick={() => {
                        focusIdx.current = sections.indexOf(s)
                        setSections((l) => l.filter((x) => x.id !== s.id))
                      }}>
                      Quitar
                    </button>
                  </div>
                </div>
                {expanded && (
                  <div className="grid gap-4 border-t border-line pt-4">
                    <div className="grid gap-1">
                      <label htmlFor={`scene-${s.id}`} className={labelCls}>
                        Escena
                      </label>
                      <select id={`scene-${s.id}`} className={field} value={s.scene} onChange={(e) => replace({ ...s, scene: e.target.value as 'grafito' | 'papel' })}>
                        <option value="grafito">Grafito (oscuro)</option>
                        <option value="papel">Papel (claro)</option>
                      </select>
                    </div>
                    {editor(s)}
                  </div>
                )}
              </div>
            )
          }}
        />

        <div
          className="relative flex flex-wrap items-center gap-3"
          onKeyDown={(e) => {
            if (e.key === 'Escape' && menu) {
              setMenu(false)
              trigger.current?.focus()
            }
          }}
        >
          <button ref={trigger} type="button" className={smallBtn} aria-expanded={menu} aria-controls="add-section-list" onClick={() => setMenu((v) => !v)}>
            Añadir sección
          </button>
          {menu && (
            <ul id="add-section-list" aria-label="Tipos de sección" className="absolute left-0 top-full z-10 mt-1 grid min-w-56 border border-line bg-bg">
              {HOME_SECTION_TYPES.map((t) => (
                <li key={t}>
                  <button type="button" className="min-h-11 w-full px-4 text-left hover:bg-surface hover:text-accent" onClick={() => add(t)}>
                    {SECTION_LABEL[t]}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-4">
          <button type="button" className={submitBtn} disabled={pending} onClick={save}>
            Guardar borrador
          </button>
          {/* Dos elementos distintos: cambiar el `role` de uno solo no se anuncia de forma fiable. */}
          <p role="status" className="min-h-5 font-mono text-sm text-muted">
            {status?.ok === false ? '' : (status?.text ?? (pending ? 'Guardando…' : ''))}
          </p>
          {status?.ok === false && (
            <p role="alert" className="font-mono text-sm text-accent">
              {status.text}
            </p>
          )}
        </div>
      </div>
      <PreviewFrame key={saves} path={previewPath} />
    </div>
  )
}
