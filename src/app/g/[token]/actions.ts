'use server'

import { cookies, headers } from 'next/headers'
import { redirect } from 'next/navigation'
import { z } from 'zod'
import { attemptLogin } from '@/server/galleries/access'
import { cookieName, cookieOptions, signAccess } from '@/server/galleries/cookie'
import { ipHash } from '@/server/galleries/ip'
import { createSupabaseAdminClient } from '@/server/supabase'

/** Solo códigos: nunca el hash de la contraseña ni datos de la galería. El idioma del mensaje lo pone la UI. */
export type EnterState = { error: 'invalid' | 'rate' | 'expired' | 'unavailable' } | null

const input = z.object({
  token: z.string().regex(/^[A-Za-z0-9_-]{22}$/),
  password: z.string().min(1).max(128),
})

export async function enterGallery(token: string, _prev: EnterState, formData: FormData): Promise<EnterState> {
  const parsed = input.safeParse({ token, password: formData.get('password') })
  if (!parsed.success) return { error: 'invalid' }

  const db = createSupabaseAdminClient()
  let result: Awaited<ReturnType<typeof attemptLogin>>
  try {
    result = await attemptLogin(db, parsed.data.token, parsed.data.password, ipHash(await headers()), new Date())
  } catch (e) {
    console.error('gallery login failed', e instanceof Error ? e.name : 'unknown') // falla cerrado: sin cookie
    return { error: 'unavailable' }
  }
  if (!result.ok) return { error: result.error === 'not-found' ? 'invalid' : result.error }

  ;(await cookies()).set(
    cookieName(parsed.data.token),
    signAccess(result.galleryId, result.exp, result.passwordHash),
    cookieOptions(parsed.data.token, result.exp),
  )
  const { error } = await db.from('gallery_events').insert({ gallery_id: result.galleryId, kind: 'access' })
  if (error) console.error('gallery access event failed', error.code ?? 'unknown') // no bloquea el acceso
  redirect(`/g/${parsed.data.token}`)
}
