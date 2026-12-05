export type ContactInput = { name: string; email: string; projectType: string; message: string; website: string }
export type ContactField = 'name' | 'email' | 'message'
export type ContactError = 'required' | 'invalid' | 'tooShort' | 'tooLong'
export type ContactResult = { ok: true; spam?: true } | { ok: false; errors: Partial<Record<ContactField, ContactError>> }

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/

export function validateContact(input: ContactInput): ContactResult {
  // Honeypot lleno: se responde como éxito para no dar pistas al bot, pero no se envía.
  if (input.website.trim()) return { ok: true, spam: true }
  const errors: Partial<Record<ContactField, ContactError>> = {}
  const name = input.name.trim()
  const message = input.message.trim()
  if (!name) errors.name = 'required'
  else if (name.length > 120) errors.name = 'tooLong'
  if (!input.email.trim()) errors.email = 'required'
  else if (!EMAIL.test(input.email.trim())) errors.email = 'invalid'
  if (!message) errors.message = 'required'
  else if (message.length < 10) errors.message = 'tooShort'
  else if (message.length > 4000) errors.message = 'tooLong'
  return Object.keys(errors).length ? { ok: false, errors } : { ok: true }
}

/** Límite de envíos por clave (IP) en una ventana de tiempo; en memoria del proceso. */
export function createRateLimiter({ max, windowMs, now = Date.now }: { max: number; windowMs: number; now?: () => number }) {
  const hits = new Map<string, number[]>()
  return (key: string): boolean => {
    const t = now()
    const recent = (hits.get(key) ?? []).filter((x) => t - x < windowMs)
    if (recent.length >= max) {
      hits.set(key, recent)
      return false
    }
    recent.push(t)
    hits.set(key, recent)
    return true
  }
}
