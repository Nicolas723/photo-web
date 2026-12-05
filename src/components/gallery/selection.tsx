'use client'

import { createContext, useContext } from 'react'

/** Modo de selección de la galería: las fotos se marcan en lugar de abrir el lightbox. */
export type Selection = {
  active: boolean
  selected: ReadonlySet<string>
  onToggle(id: string): void
}

export const SelectionContext = createContext<Selection | null>(null)
export const useSelection = () => useContext(SelectionContext)
