import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, it, vi } from 'vitest'
import { HomeBuilder } from '@/components/admin/HomeBuilder'
import { defaultSection } from '@/lib/admin/home-sections'

const a = { ...defaultSection('manifesto'), id: 'a' }
const b = { ...defaultSection('cta'), id: 'b' }
const props = { photos: [], mediaBaseUrl: 'https://m.test', projects: [], onSave: vi.fn(async (sections: unknown) => (void sections, { ok: true as const })) }

const headings = () => screen.getAllByRole('listitem').map((li) => within(li).getByTestId('section-type').textContent)

it('Bajar con el teclado cambia el orden', async () => {
  render(<HomeBuilder initial={[a, b]} {...props} />)
  expect(headings()).toEqual(['Frase', 'Llamada a la acción'])
  screen.getByRole('button', { name: /Bajar Frase/ }).focus()
  await userEvent.keyboard('{Enter}')
  expect(headings()).toEqual(['Llamada a la acción', 'Frase'])
})

it('añadir una sección y guardar envía la lista completa', async () => {
  const onSave = vi.fn(async (sections: unknown) => (void sections, { ok: true as const }))
  render(<HomeBuilder initial={[a]} {...props} onSave={onSave} />)
  await userEvent.click(screen.getByRole('button', { name: 'Añadir sección' }))
  await userEvent.click(screen.getByRole('menuitem', { name: 'Cinta de texto' }))
  await userEvent.click(screen.getByRole('button', { name: 'Guardar borrador' }))
  expect(onSave).toHaveBeenCalledTimes(1)
  const sent = onSave.mock.calls[0][0] as { type: string }[]
  expect(sent.map((s) => s.type)).toEqual(['manifesto', 'marquee'])
})
