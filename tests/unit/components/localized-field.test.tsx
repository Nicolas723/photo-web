import { describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { LocalizedField } from '@/components/admin/LocalizedField'

describe('LocalizedField: traducción', () => {
  it('al pulsar rellena el campo en inglés, que sigue editable', async () => {
    let resolve!: (v: { ok: true; text: string }) => void
    const translate = vi.fn(() => new Promise<{ ok: true; text: string }>((r) => (resolve = r)))
    render(<LocalizedField name="title" label="Título" es="Hola" translate={translate} available />)
    const btn = screen.getByRole('button', { name: /traducir automáticamente/i })
    expect(btn).not.toHaveAttribute('aria-disabled', 'true')
    await userEvent.click(btn)
    expect(translate).toHaveBeenCalledWith('Hola')
    expect(screen.getByRole('button', { name: /traduciendo/i })).toHaveAttribute('aria-busy', 'true')
    resolve({ ok: true, text: 'Hello' })
    const en = screen.getByLabelText('Título (en)') as HTMLInputElement
    await waitFor(() => expect(en.value).toBe('Hello'))
    await userEvent.type(en, '!')
    expect(en.value).toBe('Hello!')
  })

  it('un error muestra el mensaje en español en role=alert', async () => {
    const translate = vi.fn(async () => ({ ok: false as const, error: 'failed' as const }))
    render(<LocalizedField name="title" label="Título" es="Hola" translate={translate} available />)
    await userEvent.click(screen.getByRole('button', { name: /traducir automáticamente/i }))
    expect((await screen.findByRole('alert')).textContent).toMatch(/no se pudo traducir/i)
  })

  it('sin disponibilidad queda desactivado con su explicación y no llama', async () => {
    const translate = vi.fn()
    render(<LocalizedField name="title" label="Título" es="Hola" translate={translate} available={false} />)
    const btn = screen.getByRole('button', { name: /traducir automáticamente/i })
    expect(btn).toHaveAttribute('aria-disabled', 'true')
    expect(screen.getByText('Activa AI Gateway en Vercel para usar la traducción')).toBeInTheDocument()
    await userEvent.click(btn)
    expect(translate).not.toHaveBeenCalled()
  })
})
