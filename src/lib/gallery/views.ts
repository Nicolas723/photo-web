import { VIEW_IDS, type GallerySettings, type ViewId } from '@/content/model'

const isView = (v: unknown): v is ViewId => typeof v === 'string' && (VIEW_IDS as readonly string[]).includes(v)

/** Vista actual y habilitadas; nunca devuelve una vista no habilitada ni una lista vacía. */
export function resolveViews(settings: GallerySettings, requested: string | null): { current: ViewId; enabled: ViewId[] } {
  const enabled = [...new Set(settings.enabledViews.filter(isView))]
  if (!enabled.length) enabled.push('grid')
  const current = isView(requested) && enabled.includes(requested) ? requested : enabled.includes(settings.defaultView) ? settings.defaultView : enabled[0]
  return { current, enabled }
}
