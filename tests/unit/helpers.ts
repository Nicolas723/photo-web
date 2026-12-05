import { vi } from 'vitest'

/** matchMedia controlable para jsdom; devuelve un setter para simular cambios. */
export function mockMatchMedia(initial: boolean) {
  let matches = initial
  const listeners = new Set<(e: { matches: boolean }) => void>()
  window.matchMedia = vi.fn().mockImplementation((query: string) => ({
    get matches() {
      return matches
    },
    media: query,
    addEventListener: (_: string, cb: (e: { matches: boolean }) => void) => listeners.add(cb),
    removeEventListener: (_: string, cb: (e: { matches: boolean }) => void) => listeners.delete(cb),
  }))
  return (next: boolean) => {
    matches = next
    listeners.forEach((cb) => cb({ matches: next }))
  }
}

/** matchMedia por consulta: { '(pointer: fine)': true, '(prefers-reduced-motion: reduce)': false } */
export function mockMediaQueries(map: Record<string, boolean>) {
  window.matchMedia = vi.fn().mockImplementation((query: string) => ({
    matches: map[query] ?? false,
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
  }))
}
