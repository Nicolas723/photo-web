import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'

vi.mock('@/app/admin/(panel)/publicar/actions', () => ({ publishDrafts: vi.fn(), discardDrafts: vi.fn() }))

import { PublishBar } from '@/components/admin/PublishBar'

describe('PublishBar', () => {
  it('sin cambios pendientes no muestra la barra', () => {
    render(<PublishBar pending={false} />)
    expect(screen.queryByText('Hay cambios sin publicar')).toBeNull()
  })
  it('Publicar anuncia el resultado en role=status', async () => {
    const onPublish = vi.fn(async () => ({ ok: true }) as const)
    render(<PublishBar pending onPublish={onPublish} />)
    await userEvent.click(screen.getByRole('button', { name: 'Publicar' }))
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('Cambios publicados.'))
  })
  it('Descartar pide confirmación; si se cancela no descarta', async () => {
    const onDiscard = vi.fn(async () => ({ ok: true }) as const)
    const confirmFn = vi.fn(() => false)
    render(<PublishBar pending onDiscard={onDiscard} confirmFn={confirmFn} />)
    await userEvent.click(screen.getByRole('button', { name: 'Descartar' }))
    expect(confirmFn).toHaveBeenCalled()
    expect(onDiscard).not.toHaveBeenCalled()
  })
  it('error de permisos → mensaje en role=status', async () => {
    const onDiscard = vi.fn(async () => ({ ok: false, error: 'forbidden' }) as const)
    render(<PublishBar pending onDiscard={onDiscard} confirmFn={() => true} />)
    await userEvent.click(screen.getByRole('button', { name: 'Descartar' }))
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('No tienes permiso'))
  })
})
