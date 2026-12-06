const MONTHS = {
  es: ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'],
  en: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'],
} as const

/**
 * Fecha de la sesión (`YYYY-MM-DD`) en el idioma de la galería: "14 de diciembre de 2026" / "December 14, 2026".
 * Se descompone a mano: `new Date('YYYY-MM-DD')` es UTC y en zonas con desfase negativo muestra el día anterior.
 * Una fecha ausente o inválida devuelve cadena vacía.
 */
export function formatSessionDate(date: string | null | undefined, locale: 'es' | 'en'): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date ?? '')
  if (!m) return ''
  const [year, month, day] = [Number(m[1]), Number(m[2]), Number(m[3])]
  const check = new Date(Date.UTC(year, month - 1, day))
  if (check.getUTCFullYear() !== year || check.getUTCMonth() !== month - 1 || check.getUTCDate() !== day) return ''
  const name = MONTHS[locale][month - 1]
  return locale === 'en' ? `${name} ${day}, ${year}` : `${day} de ${name} de ${year}`
}
