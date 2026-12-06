'use client'

import { useLayoutEffect, useRef, useState } from 'react'
import { useMotion } from './MotionProvider'

type Props = { items: string[]; speed?: number; outline?: boolean; className?: string }

function Row({ items, outline, copy, wrap }: { items: string[]; outline?: boolean; copy?: boolean; wrap?: boolean }) {
  return (
    <span data-marquee-copy={copy ? '' : undefined} aria-hidden={copy ? true : undefined} className={wrap ? 'flex min-w-0 flex-wrap items-center gap-y-[0.15em]' : 'flex shrink-0 items-center'}>
      {items.map((item, i) => (
        <span key={i} className="flex items-center">
          <span className={outline && i % 2 === 1 ? 'text-outline' : undefined}>{item}</span>
          <span className="px-[0.35em] text-accent" aria-hidden>
            /
          </span>
        </span>
      ))}
    </span>
  )
}

/** Texto en desplazamiento continuo; con movimiento reducido o intensidad baja queda estático. */
export function Marquee({ items, speed = 40, outline = true, className = '' }: Props) {
  const { marquee, scale } = useMotion()
  const first = useRef<HTMLDivElement>(null)
  const [duration, setDuration] = useState(30)

  useLayoutEffect(() => {
    if (!marquee || !first.current) return
    const w = first.current.firstElementChild?.getBoundingClientRect().width ?? 0
    if (w > 0) setDuration(w / (speed * scale))
  }, [marquee, speed, scale, items])

  if (!marquee) {
    return (
      <div className={`-mt-[0.17em] overflow-hidden pt-[0.25em] pb-[0.08em] px-[calc(var(--space-unit)*1.5)] ${className}`}>
        <Row items={items} outline={outline} wrap />
      </div>
    )
  }
  return (
    <div className={`-mt-[0.17em] overflow-hidden pt-[0.25em] pb-[0.08em] ${className}`}>
      <div ref={first} className="flex w-max animate-[marquee_linear_infinite]" style={{ animationDuration: `${duration}s` }}>
        <Row items={items} outline={outline} />
        <Row items={items} outline={outline} copy />
      </div>
    </div>
  )
}
