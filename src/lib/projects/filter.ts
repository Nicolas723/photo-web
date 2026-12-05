import { CATEGORIES, type Category, type Project } from '@/content/model'

export type ProjectFilter = { category: Category | null; tag: string | null }

export function filterProjects(projects: Project[], f: ProjectFilter): Project[] {
  return projects.filter((p) => (!f.category || p.category === f.category) && (!f.tag || p.tags.includes(f.tag)))
}

export function availableTags(projects: Project[], category: Category | null): string[] {
  const tags = new Set(filterProjects(projects, { category, tag: null }).flatMap((p) => p.tags))
  return [...tags].sort((a, b) => a.localeCompare(b, 'es'))
}

export function parseCategory(v: string | null): Category | null {
  return v && (CATEGORIES as readonly string[]).includes(v) ? (v as Category) : null
}
