'use client'

import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import type { ComponentProps, MouseEvent } from 'react'
import { useCurtain } from './Curtain'

type Props = Omit<ComponentProps<typeof Link>, 'href'> & { href: string }

/** Ruta sin #hash ni ?query. */
const pathOf = (href: string) => href.split(/[?#]/)[0] || '/'

const isModified = (e: MouseEvent) => e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0

/** Enlace interno que cubre con la cortina antes de navegar. Si llegan varios clics, gana el último. */
export function TransitionLink({ href, onClick, target, ...rest }: Props) {
  const router = useRouter()
  const pathname = usePathname()
  const curtain = useCurtain()

  const handleClick = async (e: MouseEvent<HTMLAnchorElement>) => {
    onClick?.(e)
    if (e.defaultPrevented || isModified(e) || (target && target !== '_self')) return
    if (pathOf(href) === pathname && href !== pathname) {
      // Solo cambia #hash o ?query: navegación nativa de next/link, sin cortina.
      curtain.beginNavigation()
      curtain.consumeNavigation()
      return
    }
    if (href === pathname) {
      // Un clic a la página actual también es "el último": anula cualquier navegación en curso.
      curtain.beginNavigation()
      curtain.consumeNavigation()
      void curtain.reveal()
      return
    }
    e.preventDefault()
    const id = curtain.beginNavigation()
    await curtain.cover()
    if (!curtain.isCurrentNavigation(id)) return
    router.push(href)
  }

  return <Link href={href} target={target} onClick={handleClick} {...rest} />
}
