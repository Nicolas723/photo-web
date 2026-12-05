import 'server-only'
import { cacheLife, cacheTag } from 'next/cache'
import type { SiteContentSource } from '@/content/types'
import { getServerEnv } from '@/server/env'
import { createSupabasePublicClient } from '@/server/supabase'
import {
  fetchAbout,
  fetchContact,
  fetchHomeSections,
  fetchProject,
  fetchProjects,
  fetchSettings,
  fetchTheme,
} from './queries'

// Envoltorios finos con caché. Dentro no se leen cookies ni headers: el cliente es el público.

function mediaBaseUrl(): string {
  const env = getServerEnv()
  if (!env) throw new Error('Backend no configurado: faltan variables de entorno')
  return env.mediaBaseUrl
}

export const supabaseSource: SiteContentSource = {
  async getTheme() {
    'use cache'
    cacheTag('content')
    cacheLife('hours')
    return fetchTheme(createSupabasePublicClient())
  },
  async getSettings() {
    'use cache'
    cacheTag('content')
    cacheLife('hours')
    return fetchSettings(createSupabasePublicClient())
  },
  async getProjects() {
    'use cache'
    cacheTag('content')
    cacheLife('hours')
    return fetchProjects(createSupabasePublicClient(), mediaBaseUrl())
  },
  async getProject(slug: string) {
    'use cache'
    cacheTag('content')
    cacheLife('hours')
    return fetchProject(createSupabasePublicClient(), mediaBaseUrl(), slug)
  },
  async getHomeSections() {
    'use cache'
    cacheTag('content')
    cacheLife('hours')
    return fetchHomeSections(createSupabasePublicClient(), mediaBaseUrl())
  },
  async getAboutPage() {
    'use cache'
    cacheTag('content')
    cacheLife('hours')
    return fetchAbout(createSupabasePublicClient(), mediaBaseUrl())
  },
  async getContactPage() {
    'use cache'
    cacheTag('content')
    cacheLife('hours')
    return fetchContact(createSupabasePublicClient())
  },
}
