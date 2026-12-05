import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'

vi.mock('@/app/admin/(panel)/tema/actions', () => ({ saveThemeDraft: vi.fn() }))

import { ThemeEditor } from '@/components/admin/ThemeEditor'
import { CORTE_PRESET } from '@/theme/presets'

import type { SaveThemeResult } from '@/app/admin/(panel)/tema/actions'

const setup = (onSave = vi.fn(async (): Promise<SaveThemeResult> => ({ ok: true }))) => {
  render(<ThemeEditor initial={CORTE_PRESET} onSave={onSave} />)
  const frame = screen.getByTitle('Vista previa del sitio') as HTMLIFrameElement
  const post = vi.spyOn(frame.contentWindow!, 'postMessage')
  return { post, onSave }
}

describe('ThemeEditor', () => {
  it('al cambiar el acento envía corte:theme al iframe', () => {
    const { post } = setup()
    fireEvent.change(screen.getByLabelText('Acento grafito (selector)'), { target: { value: '#00ff00' } })
    expect(post).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'corte:theme', tokens: expect.objectContaining({ scenes: expect.objectContaining({ grafito: expect.objectContaining({ accent: '#00ff00' }) }) }) }),
      window.location.origin,
    )
  })
  it('avisa del contraste bajo (< 4.5:1) por escena', () => {
    setup()
    expect(screen.queryByText(/Contraste bajo/)).toBeNull()
    fireEvent.change(screen.getByLabelText('Texto papel (selector)'), { target: { value: '#eeeeee' } })
    expect(screen.getByText(/Contraste bajo en Papel/)).toBeInTheDocument()
    expect(screen.queryByText(/Contraste bajo en Grafito/)).toBeNull()
  })
  it('Guardar borrador llama a onSave con el tema y anuncia el resultado', async () => {
    const { onSave } = setup()
    await userEvent.click(screen.getByRole('button', { name: 'Guardar borrador' }))
    expect(onSave).toHaveBeenCalledWith(CORTE_PRESET)
    await waitFor(() => expect(screen.getByText('Borrador guardado.')).toBeInTheDocument())
  })
  it('muestra el error del servidor', async () => {
    setup(vi.fn(async (): Promise<SaveThemeResult> => ({ ok: false, error: 'Sesión caducada. Entra de nuevo.' })))
    await userEvent.click(screen.getByRole('button', { name: 'Guardar borrador' }))
    await waitFor(() => expect(screen.getByText('Sesión caducada. Entra de nuevo.')).toBeInTheDocument())
  })
})
