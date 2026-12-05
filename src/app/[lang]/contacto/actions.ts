'use server'

import { headers } from 'next/headers'
import { getContactSender } from '@/lib/contact/sender'
import { createRateLimiter, validateContact, type ContactInput, type ContactResult } from '@/lib/contact/validate'

export type ContactState = (ContactResult & { values?: ContactInput; rateLimited?: boolean }) | null

const limit = createRateLimiter({ max: 5, windowMs: 10 * 60_000 })

export async function submitContact(_prev: ContactState, formData: FormData): Promise<ContactState> {
  const values: ContactInput = {
    name: String(formData.get('name') ?? ''),
    email: String(formData.get('email') ?? ''),
    projectType: String(formData.get('projectType') ?? ''),
    message: String(formData.get('message') ?? ''),
    website: String(formData.get('website') ?? ''),
  }
  const result = validateContact(values)
  if (!result.ok) return { ...result, values }
  if (result.spam) return { ok: true }

  const h = await headers()
  const ip = h.get('x-forwarded-for')?.split(',')[0]?.trim() || h.get('x-real-ip') || 'local'
  if (!limit(ip)) return { ok: false, errors: {}, values, rateLimited: true }

  const { website: _honeypot, ...msg } = values
  void _honeypot
  await getContactSender().send(msg)
  return { ok: true }
}
