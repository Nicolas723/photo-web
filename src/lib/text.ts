/** Divide un texto en líneas por saltos de línea explícitos. */
export const splitLines = (text: string) =>
  text
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)
