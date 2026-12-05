import { expect, it } from 'vitest'
import { resolveViews } from '@/lib/gallery/views'
import type { GallerySettings } from '@/content/model'

const s: GallerySettings = { defaultView: 'masonry', enabledViews: ['grid', 'masonry'], slideshow: true, gridColumns: 3 }

it('respeta la vista pedida si está habilitada', () => expect(resolveViews(s, 'grid').current).toBe('grid'))
it('vista inválida cae a la por defecto', () => expect(resolveViews(s, 'xxx').current).toBe('masonry'))
it('vista válida pero no habilitada cae a la por defecto', () => expect(resolveViews(s, 'list').current).toBe('masonry'))
it('por defecto no habilitada cae a la primera', () => {
  expect(resolveViews({ ...s, defaultView: 'list' }, null)).toEqual({ current: 'grid', enabled: ['grid', 'masonry'] })
})
it('sin vistas habilitadas usa grid', () => expect(resolveViews({ ...s, enabledViews: [] }, null)).toEqual({ current: 'grid', enabled: ['grid'] }))
it('filtra ids inválidos y duplicados', () => {
  expect(resolveViews({ ...s, enabledViews: ['grid', 'grid', 'nope' as never, 'masonry'] }, null).enabled).toEqual(['grid', 'masonry'])
})
