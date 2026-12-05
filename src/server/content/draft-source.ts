import 'server-only'
import type { SupabaseClient } from '@supabase/supabase-js'
import type { SiteContentSource } from '@/content/types'
import {
  fetchAbout,
  fetchContact,
  fetchHomeSections,
  fetchProject,
  fetchProjects,
  fetchSettings,
  fetchTheme,
} from './queries'

/**
 * Fuente de la vista previa: lee los `*_draft` (o lo publicado si el borrador es null).
 * SIN caché a propósito. `db` debe ser el cliente admin y solo se crea tras comprobar que quien
 * pide es admin (ver `getContentSource`). Los proyectos siguen su propio estado: solo publicados.
 */
export function createDraftSource(db: SupabaseClient, mediaBaseUrl: string): SiteContentSource {
  return {
    getTheme: () => fetchTheme(db, 'draft'),
    getSettings: () => fetchSettings(db, 'draft'),
    getProjects: () => fetchProjects(db, mediaBaseUrl),
    getProject: (slug) => fetchProject(db, mediaBaseUrl, slug),
    getHomeSections: () => fetchHomeSections(db, mediaBaseUrl, 'draft'),
    getAboutPage: () => fetchAbout(db, mediaBaseUrl, 'draft'),
    getContactPage: () => fetchContact(db, 'draft'),
  }
}
