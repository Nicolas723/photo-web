import Link from 'next/link'

const base = 'px-3 py-2 font-mono text-sm uppercase tracking-widest'

/** Pestañas Datos / Fotos de un proyecto. */
export function ProjectTabs({ id, current }: { id: string; current: 'datos' | 'fotos' }) {
  const tab = (key: 'datos' | 'fotos', label: string, href: string) =>
    current === key ? (
      <span aria-current="page" className={`${base} border-b-2 border-accent`}>
        {label}
      </span>
    ) : (
      <Link href={href} className={`${base} text-muted hover:text-accent`}>
        {label}
      </Link>
    )
  return (
    <nav aria-label="Secciones del proyecto" className="flex gap-1 border-b border-line">
      {tab('datos', 'Datos', `/admin/proyectos/${id}`)}
      {tab('fotos', 'Fotos', `/admin/proyectos/${id}/fotos`)}
    </nav>
  )
}
