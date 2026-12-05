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
  await userEvent.click(screen.getByRole('button', { name: 'Cinta de texto' }))
  await userEvent.click(screen.getByRole('button', { name: 'Guardar borrador' }))
  expect(onSave).toHaveBeenCalledTimes(1)
  const sent = onSave.mock.calls[0][0] as { type: string }[]
  expect(sent.map((s) => s.type)).toEqual(['manifesto', 'marquee'])
})

it('Escape cierra la lista y devuelve el foco; al añadir el foco va a la sección nueva', async () => {
  render(<HomeBuilder initial={[a]} {...props} />)
  const trigger = screen.getByRole('button', { name: 'Añadir sección' })
  await userEvent.click(trigger)
  expect(trigger).toHaveAttribute('aria-expanded', 'true')
  await userEvent.keyboard('{Escape}')
  expect(trigger).toHaveAttribute('aria-expanded', 'false')
  expect(trigger).toHaveFocus()
  await userEvent.click(trigger)
  await userEvent.click(screen.getByRole('button', { name: 'Frase' }))
  const toggles = screen.getAllByRole('button', { name: /^Cerrar/ })
  expect(toggles[0]).toHaveFocus()
})

it('avisa de secciones descartadas y pide confirmar al guardar', async () => {
  const onSave = vi.fn(async (sections: unknown, confirmDrop?: boolean) => (void sections, void confirmDrop, { ok: true as const }))
  const confirm = vi.spyOn(window, 'confirm').mockReturnValue(true)
  render(<HomeBuilder initial={[a]} dropped={2} {...props} onSave={onSave} />)
  expect(screen.getByRole('alert')).toHaveTextContent('2 secciones con datos no válidos')
  await userEvent.click(screen.getByRole('button', { name: 'Guardar borrador' }))
  expect(confirm).toHaveBeenCalled()
  expect(onSave.mock.calls[0][1]).toBe(true)
  confirm.mockReturnValue(false)
  await userEvent.click(screen.getByRole('button', { name: 'Guardar borrador' }))
  expect(onSave).toHaveBeenCalledTimes(1)
})

it('los botones Quitar incluyen el índice de la sección', () => {
  render(<HomeBuilder initial={[a, b]} {...props} />)
  expect(screen.getByRole('button', { name: 'Quitar Frase 1' })).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Quitar Llamada a la acción 2' })).toBeInTheDocument()
})
