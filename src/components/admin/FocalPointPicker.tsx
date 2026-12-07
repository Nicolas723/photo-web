'use client'

import { useRef, type KeyboardEvent, type PointerEvent } from 'react'

type Props = { src: string; alt: string; x: number; y: number; onChange: (x: number, y: number) => void }

const clamp = (n: number) => Math.min(100, Math.max(0, Math.round(n)))
const slider = 'inline-flex min-h-11 flex-1 items-center justify-between gap-3 border border-line px-3 font-mono text-xs uppercase tracking-widest outline-none focus-visible:border-accent focus-visible:outline-2 focus-visible:outline-accent'

/** Elige el punto de enfoque de una foto: clic o arrastre sobre la imagen, o dos controles deslizantes con flechas del teclado. */
export function FocalPointPicker({ src, alt, x, y, onChange }: Props) {
  const box = useRef<HTMLDivElement>(null)
  const pressed = useRef(false)

  const fromPointer = (e: PointerEvent<HTMLDivElement>) => {
    const r = box.current!.getBoundingClientRect()
    if (!r.width || !r.height) return
    onChange(clamp(((e.clientX - r.left) / r.width) * 100), clamp(((e.clientY - r.top) / r.height) * 100))
  }
  const onDown = (e: PointerEvent<HTMLDivElement>) => {
    if (e.button > 0) return
    pressed.current = true
    e.currentTarget.setPointerCapture?.(e.pointerId)
    fromPointer(e)
  }
  const onMove = (e: PointerEvent<HTMLDivElement>) => {
    if (pressed.current) fromPointer(e)
  }
  const onUp = (e: PointerEvent<HTMLDivElement>) => {
    pressed.current = false
    e.currentTarget.releasePointerCapture?.(e.pointerId)
  }

  const keys = (axis: 'x' | 'y') => (e: KeyboardEvent<HTMLDivElement>) => {
    const step = e.shiftKey ? 5 : 1
    const dir: Record<string, number> = axis === 'x' ? { ArrowRight: 1, ArrowLeft: -1 } : { ArrowDown: 1, ArrowUp: -1 }
    const cur = axis === 'x' ? x : y
    let next: number | null = null
    if (e.key in dir) next = cur + step * dir[e.key]
    else if (e.key === 'Home') next = 0
    else if (e.key === 'End') next = 100
    if (next === null) return
    e.preventDefault()
    const v = clamp(next)
    if (axis === 'x') onChange(v, y)
    else onChange(x, v)
  }

  return (
    <div className="grid gap-2">
      <div
        ref={box}
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={onUp}
        className="relative w-full max-w-xl cursor-crosshair touch-none select-none"
      >
        {/* eslint-disable-next-line @next/next/no-img-element -- miniatura firmada de R2 */}
        <img src={src} alt={alt} draggable={false} className="block w-full" />
        <span
          aria-hidden="true"
          data-slot="focal-dot"
          className="pointer-events-none absolute size-5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow-[0_0_0_2px_rgb(0_0_0/0.8)]"
          style={{ left: `${x}%`, top: `${y}%` }}
        />
      </div>
      <div className="flex max-w-xl flex-wrap gap-3">
        <div role="slider" tabIndex={0} aria-label="Enfoque horizontal" aria-orientation="horizontal" aria-valuemin={0} aria-valuemax={100} aria-valuenow={x} aria-valuetext={`${x} %`} onKeyDown={keys('x')} className={slider}>
          <span>Horizontal</span>
          <span>{x} %</span>
        </div>
        <div role="slider" tabIndex={0} aria-label="Enfoque vertical" aria-orientation="vertical" aria-valuemin={0} aria-valuemax={100} aria-valuenow={y} aria-valuetext={`${y} %`} onKeyDown={keys('y')} className={slider}>
          <span>Vertical</span>
          <span>{y} %</span>
        </div>
      </div>
      <p className="text-xs text-muted">Haz clic o arrastra sobre la foto. Con el teclado, las flechas mueven el punto un 1 % y con Mayús un 5 %.</p>
    </div>
  )
}
