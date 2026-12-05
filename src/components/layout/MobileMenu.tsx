'use client'

import { TransitionLink as Link } from '@/components/motion/TransitionLink'
import { useCallback, useEffect, useId, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import type { SiteSettings } from '@/content/types'
import type { Locale } from '@/i18n/config'
import { localePath, t } from '@/i18n/localize'
import { UI } from '@/i18n/ui'
import { startSmoothScroll, stopSmoothScroll } from '@/components/motion/SmoothScroll'
import { navItems } from './nav-items'

export function MobileMenu({ settings, locale }: { settings: SiteSettings; locale: Locale }) {
  const [open, setOpen] = useState(false)
  const buttonRef = useRef<HTMLButtonElement>(null)
  const panelRef = useRef<HTMLDivElement>(null)
  const panelId = useId()
  const ui = UI[locale]

  const close = useCallback(() => {
    setOpen(false)
    buttonRef.current?.focus()
  }, [])

  useEffect(() => {
    if (!open) return
    const panel = panelRef.current
    panel?.querySelector<HTMLElement>('a,button')?.focus()
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    stopSmoothScroll()

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        close()
        return
      }
      if (e.key !== 'Tab' || !panel) return
      const items = Array.from(panel.querySelectorAll<HTMLElement>('a,button'))
      const first = items[0]
      const last = items[items.length - 1]
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault()
        last?.focus()
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault()
        first?.focus()
      }
    }
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = prevOverflow
      startSmoothScroll()
    }
  }, [open, close])

  return (
    <div className="md:hidden">
      <button
        ref={buttonRef}
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((v) => !v)}
        className="inline-flex min-h-11 min-w-11 items-center justify-center font-mono text-xs uppercase tracking-widest"
      >
        {ui.menu}
      </button>
      {open &&
        createPortal(
        <div
          ref={panelRef}
          id={panelId}
          role="dialog"
          aria-modal="true"
          aria-label={ui.menu}
          data-scene="grafito"
          className="fixed inset-0 z-50 flex flex-col px-6 py-5"
        >
          <div className="flex justify-end">
            <button
              type="button"
              onClick={close}
              className="inline-flex min-h-11 min-w-11 items-center justify-center font-mono text-xs uppercase tracking-widest"
            >
              {ui.close}
            </button>
          </div>
          <nav aria-label={ui.mainNav} className="mt-10 flex flex-col gap-2">
            {navItems(settings, locale).map((item) => (
              <Link key={item.href} href={item.href} onClick={() => setOpen(false)} className="display text-6xl">
                {item.label}
              </Link>
            ))}
          </nav>
          <Link
            href={localePath('/contacto', locale)}
            onClick={() => setOpen(false)}
            className="mt-auto inline-flex min-h-11 items-center font-mono text-sm text-accent"
          >
            {t(settings.nav.cta, locale)} <span aria-hidden>→</span>
          </Link>
        </div>,
          // Fuera del <header>: su mix-blend-difference no debe afectar al panel.
          document.body,
        )}
    </div>
  )
}
