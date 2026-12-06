'use client'

import { createContext, useContext, type ReactNode } from 'react'
import type { Photo } from '@/content/model'

/** Modo de selección de la galería: las fotos se marcan en lugar de abrir el lightbox. */
export type Selection = {
  active: boolean
  selected: ReadonlySet<string>
  onToggle(id: string): void
}

export const SelectionContext = createContext<Selection | null>(null)
export const useSelection = () => useContext(SelectionContext)

/** Superposición opcional por miniatura (p. ej. el corazón de favorita de las galerías privadas). */
export type ThumbOverlay = (photo: Photo) => ReactNode

export const ThumbOverlayContext = createContext<ThumbOverlay | null>(null)
export const useThumbOverlay = () => useContext(ThumbOverlayContext)
