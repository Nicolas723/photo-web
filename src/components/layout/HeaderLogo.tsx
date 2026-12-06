'use client'

import { useEffect, useRef, useState } from 'react'

type Props = { logoUrl: string; logoLightUrl: string | null }

/**
 * Logo de la cabecera según la escena que hay debajo: Grafito (oscura) usa `logoUrl`, Papel (clara)
 * `logoLightUrl ?? logoUrl`. La cabecera es global y las escenas cambian al desplazarse, así que se mira
 * qué `[data-scene]` hay bajo el logo (con un solo logo no hace falta). `alt=""`: el enlace ya tiene `aria-label`.
 */
export function HeaderLogo({ logoUrl, logoLightUrl }: Props) {
  const ref = useRef<HTMLImageElement>(null)
  const [scene, setScene] = useState<'grafito' | 'papel'>('grafito')

  useEffect(() => {
    if (!logoLightUrl) return
    let raf = 0
    const detect = () => {
      raf = 0
      const el = ref.current
      if (!el) return
      const r = el.getBoundingClientRect()
      const stack = typeof document.elementsFromPoint === 'function' ? document.elementsFromPoint(r.left + r.width / 2, r.top + r.height / 2) : []
      for (const e of stack) {
        if (el.closest('header')?.contains(e)) continue // la cabecera no es la escena de debajo
        const s = e.closest('[data-scene]')?.getAttribute('data-scene')
        if (s === 'papel' || s === 'grafito') return setScene(s)
      }
    }
    const schedule = () => {
      if (!raf) raf = requestAnimationFrame(detect)
    }
    detect()
    window.addEventListener('scroll', schedule, { passive: true })
    window.addEventListener('resize', schedule)
    return () => {
      window.removeEventListener('scroll', schedule)
      window.removeEventListener('resize', schedule)
      if (raf) cancelAnimationFrame(raf)
    }
  }, [logoLightUrl])

  const src = scene === 'papel' && logoLightUrl ? logoLightUrl : logoUrl
  // eslint-disable-next-line @next/next/no-img-element
  return <img ref={ref} src={src} alt="" className="h-8 w-auto max-w-[60vw] object-contain" />
}
