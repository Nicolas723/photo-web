import { readFileSync } from 'node:fs'
import { render } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { SortableList } from '@/components/admin/SortableList'

// Regresión: un texto en una sola línea (`truncate`) dentro de un elemento de rejilla con el ancho mínimo
// automático lo ensanchaba por encima de su columna, y el editor quedaba debajo de la vista previa.

describe('desbordamiento de los editores con vista previa', () => {
  it('SortableList: la lista y sus elementos pueden encogerse por debajo de su contenido', () => {
    const { container } = render(
      <SortableList label="x" items={[{ id: 'a' }]} getId={(i) => i.id} onReorder={() => {}} renderItem={() => <p className="truncate">{'texto largo '.repeat(40)}</p>} />,
    )
    expect(container.querySelector('ul')?.className).toContain('grid-cols-[minmax(0,1fr)]')
    expect(container.querySelector('li')?.className).toContain('min-w-0')
  })

  it.each(['HomeBuilder', 'AboutEditor', 'ContactEditor', 'SettingsEditor', 'ThemeEditor'])('%s: las dos columnas no pueden ensancharse por su contenido', (name) => {
    const src = readFileSync(`src/components/admin/${name}.tsx`, 'utf8')
    expect(src).toMatch(/xl:grid-cols-\[minmax\(0,\d+rem\)_minmax\(0,1fr\)\]/)
    expect(src).toContain('[&>*]:min-w-0')
  })
})
