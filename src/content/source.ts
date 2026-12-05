import { seedSource } from './seed'
import type { SiteContentSource } from './types'

export function getContentSource(): SiteContentSource {
  return seedSource
}
