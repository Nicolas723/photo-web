'use client'

import { SortableList } from '../SortableList'
import { LtInput, field, labelCls } from '../text-form'
import { ltIn, ltOut, type EditorProps } from './shared'

/** Elige entre los proyectos publicados (casillas) y ordena los elegidos. */
export function FeaturedEditor({ section, onChange, projects }: EditorProps<'featured'>) {
  const titleOf = (slug: string) => projects.find((p) => p.slug === slug)?.title ?? slug
  const toggle = (slug: string, on: boolean) =>
    onChange({ ...section, projectSlugs: on ? [...section.projectSlugs, slug] : section.projectSlugs.filter((s) => s !== slug) })
  return (
    <div className="grid gap-4">
      <LtInput label="Título" value={ltIn(section.title)} onChange={(v) => onChange({ ...section, title: ltOut(v) })} />
      <div className="grid gap-1">
        <label className={labelCls} htmlFor={`layout-${section.id}`}>
          Disposición
        </label>
        <select id={`layout-${section.id}`} className={field} value={section.layout} onChange={(e) => onChange({ ...section, layout: e.target.value as 'strip' | 'grid' })}>
          <option value="strip">Tira</option>
          <option value="grid">Cuadrícula</option>
        </select>
      </div>
      <fieldset className="grid gap-2">
        <legend className={labelCls}>Proyectos publicados</legend>
        {projects.length === 0 && <p className="font-mono text-sm text-muted">No hay proyectos publicados.</p>}
        {projects.map((p) => (
          <label key={p.slug} className="flex min-h-11 items-center gap-3">
            <input type="checkbox" checked={section.projectSlugs.includes(p.slug)} onChange={(e) => toggle(p.slug, e.target.checked)} className="h-5 w-5" />
            {p.title}
          </label>
        ))}
      </fieldset>
      {section.projectSlugs.length > 1 && (
        <div className="grid gap-2">
          <span className={labelCls}>Orden de los elegidos</span>
          <SortableList
            label="Proyectos destacados"
            items={section.projectSlugs}
            getId={(s) => s}
            getLabel={titleOf}
            renderItem={titleOf}
            onReorder={(ids) => onChange({ ...section, projectSlugs: ids })}
          />
        </div>
      )}
    </div>
  )
}
