'use server'

import { draftMode } from 'next/headers'
import { redirect } from 'next/navigation'
import { z } from 'zod'
import { safeAdminNext } from '@/lib/admin/safe-next'
import { createSupabaseServerClient } from '@/server/supabase'
import { hasBackend } from '@/server/env'

export type LoginState = { error: 'invalid' | 'forbidden' | 'rate' | 'unavailable' } | null

const credentials = z.object({ email: z.string().trim().pipe(z.email()), password: z.string().min(1) })

export async function signIn(_prev: LoginState, formData: FormData): Promise<LoginState> {
  const parsed = credentials.safeParse({ email: formData.get('email'), password: formData.get('password') })
  if (!parsed.success || !hasBackend()) return { error: 'invalid' }

  const supabase = await createSupabaseServerClient()
  const { error } = await supabase.auth.signInWithPassword(parsed.data)
  if (error) {
    // 5xx o sin respuesta (status 0/ausente): el servicio falla, no las credenciales.
    if (!error.status || error.status >= 500) return { error: 'unavailable' }
    return { error: error.status === 429 ? 'rate' : 'invalid' }
  }

  const { data: isAdmin, error: rpcError } = await supabase.rpc('is_admin')
  if (rpcError || isAdmin !== true) {
    await supabase.auth.signOut()
    return { error: 'forbidden' }
  }
  const next = formData.get('next')
  redirect(safeAdminNext(typeof next === 'string' ? next : null))
}

export async function signOut(): Promise<void> {
  ;(await draftMode()).disable() // la vista previa no sobrevive a la sesión
  if (hasBackend()) {
    const supabase = await createSupabaseServerClient()
    await supabase.auth.signOut()
  }
  redirect('/admin/login')
}
