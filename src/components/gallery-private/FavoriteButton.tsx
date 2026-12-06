'use client'

import type { Locale } from '@/i18n/config'

const TEXT = {
  es: { add: (n: number) => `Marcar foto ${n} como favorita`, remove: (n: number) => `Quitar foto ${n} de favoritas` },
  en: { add: (n: number) => `Mark photo ${n} as favorite`, remove: (n: number) => `Remove photo ${n} from favorites` },
} as const

type Props = { number: number; favorite: boolean; locale: Locale; disabled?: boolean; thumb?: boolean; onToggle(): void }

/** Corazón de favorita. El `aria-label` es estático: el estado lo anuncia solo `aria-pressed`. */
export function FavoriteButton({ number, favorite, locale, disabled, thumb, onToggle }: Props) {
  // Etiqueta fija (la de «marcar»): el estado va en aria-pressed para que no se anuncie dos veces.
  return (
    <button
      type="button"
      aria-pressed={favorite}
      aria-label={TEXT[locale].add(number)}
      disabled={disabled}
      onClick={onToggle}
      className={`inline-flex items-center justify-center text-text transition-colors hover:text-accent disabled:opacity-50 ${thumb ? 'min-h-9 min-w-9 bg-bg/60' : 'min-h-11 min-w-11'}`}
    >
      <svg aria-hidden viewBox="0 0 24 24" width="24" height="24" fill={favorite ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round">
        <path d="M12 20.5s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 7.6a4.3 4.3 0 0 1 7.5 2.7c0 5.6-7.5 10.2-7.5 10.2z" />
      </svg>
    </button>
  )
}
