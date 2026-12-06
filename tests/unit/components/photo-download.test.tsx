import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, expect, it, vi } from 'vitest'
import { PhotoDownload } from '@/components/gallery-private/PhotoDownload'

const save = vi.fn()
vi.mock('@/lib/gallery/zip-client', () => ({ saveUrl: (...a: unknown[]) => save(...a) }))

afterEach(() => {
  vi.unstubAllGlobals()
  save.mockClear()
})

const stubFetch = () => {
  const f = vi.fn(async () => ({ ok: true, json: async () => ({ files: [{ name: 'a.jpg', url: 'https://r2.test/a' }] }) }))
  vi.stubGlobal('fetch', f)
  return f
}

it('varios formatos: el menú pide la descarga con el formato elegido y Escape lo cierra', async () => {
  const user = userEvent.setup()
  const f = stubFetch()
  render(<PhotoDownload token="tok" locale="es" allowed={['full', 'web']} photo={{ id: 'p1', hasFull: true }} />)
  const trigger = screen.getByRole('button', { name: /descargar/i })
  expect(trigger).toHaveAttribute('aria-expanded', 'false')
  await user.click(trigger)
  expect(trigger).toHaveAttribute('aria-expanded', 'true')
  await user.keyboard('{Escape}')
  expect(trigger).toHaveAttribute('aria-expanded', 'false')
  expect(trigger).toHaveFocus()
  await user.click(trigger)
  await user.click(screen.getByRole('button', { name: 'Para redes sociales' }))
  const body = JSON.parse((f.mock.calls[0] as unknown as [string, { body: string }])[1].body)
  expect(body).toMatchObject({ photoIds: ['p1'], format: 'web', zip: false })
  await vi.waitFor(() => expect(save).toHaveBeenCalledWith('https://r2.test/a', 'a.jpg'))
})

it('un solo formato: botón directo sin menú', async () => {
  const user = userEvent.setup()
  const f = stubFetch()
  render(<PhotoDownload token="tok" locale="es" allowed={['web']} photo={{ id: 'p1', hasFull: true }} />)
  await user.click(screen.getByRole('button', { name: 'Descargar' }))
  expect(JSON.parse((f.mock.calls[0] as unknown as [string, { body: string }])[1].body).format).toBe('web')
})
