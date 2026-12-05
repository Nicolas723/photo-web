'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'

export const PANEL_LINKS = [
  { href: '/admin', label: 'Resumen' },
  { href: '/admin/proyectos', label: 'Proyectos' },
  { href: '/admin/galerias', label: 'Galerías' },
  { href: '/admin/inicio', label: 'Inicio' },
  { href: '/admin/tema', label: 'Tema' },
  { href: '/admin/textos', label: 'Textos' },
  { href: '/admin/ajustes', label: 'Ajustes' },
] as const

export function isActive(pathname: string, href: string): boolean {
  return href === '/admin' ? pathname === '/admin' : pathname === href || pathname.startsWith(`${href}/`)
}

export function PanelNav() {
  const pathname = usePathname()
  return (
    <nav aria-label="Panel">
      <ul className="flex gap-1 overflow-x-auto md:flex-col">
        {PANEL_LINKS.map(({ href, label }) => {
          const active = isActive(pathname, href)
          return (
            <li key={href}>
              <Link
                href={href}
                aria-current={active ? 'page' : undefined}
                className={`inline-flex min-h-11 items-center whitespace-nowrap px-3 py-2 font-mono text-sm uppercase tracking-widest transition-colors hover:text-accent ${
                  active ? 'border-b-2 border-accent text-text md:border-b-0 md:border-l-2' : 'text-muted'
                }`}
              >
                {label}
              </Link>
            </li>
          )
        })}
      </ul>
    </nav>
  )
}
