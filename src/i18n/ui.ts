import type { Locale } from './config'

/** Textos fijos de la interfaz (no editables desde el panel). */
export const UI = {
  es: { mainNav: 'Navegación principal', menu: 'Menú', close: 'Cerrar', home: 'Inicio', language: 'Idioma' },
  en: { mainNav: 'Main navigation', menu: 'Menu', close: 'Close', home: 'Home', language: 'Language' },
} satisfies Record<Locale, Record<string, string>>
