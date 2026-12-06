import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'

vi.mock('@/app/admin/(panel)/publicar/actions', () => ({ publishDrafts: vi.fn(), discardDrafts: vi.fn() }))
const nav = vi.hoisted(() => ({ pathname: '/admin' }))
vi.mock('next/navigation', () => ({ usePathname: () => nav.pathname }))

import { isDraftEditorPath, PublishBar } from '@/components/admin/PublishBar'

describe('PublishBar', () => {
  it('sin cambios pendientes y fuera de los editores de borrador no muestra la barra', () => {
    nav.pathname = '/admin/proyectos'
    render(<PublishBar pending={false} />)
    expect(screen.queryByText('Hay cambios sin publicar')).toBeNull()
    expect(screen.queryByRole('button', { name: 'Publicar' })).toBeNull()
  })
  it('en Inicio/Tema/Textos/Ajustes sin cambios muestra la barra en reposo con Publicar desactivado', () => {
    nav.pathname = '/admin/inicio'
    render(<PublishBar pending={false} />)
    expect(screen.getByText('No hay cambios sin publicar')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Publicar' })).toBeDisabled()
    expect(screen.queryByRole('button', { name: 'Descartar' })).toBeNull()
  })
  it('isDraftEditorPath reconoce solo los editores del borrador global', () => {
    expect(['/admin/inicio', '/admin/tema', '/admin/textos', '/admin/ajustes'].every(isDraftEditorPath)).toBe(true)
    expect(['/admin', '/admin/proyectos', '/admin/galerias/1', '/admin/inicios'].some(isDraftEditorPath)).toBe(false)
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
