import { render, screen } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import { LoginFormView } from '@/components/admin/LoginForm'
import { safeAdminNext } from '@/lib/admin/safe-next'

const base = { pending: false, action: vi.fn(), next: '/admin', disabled: false }

it('LoginForm muestra el error genérico', () => {
  render(<LoginFormView {...base} state={{ error: 'invalid' }} />)
  expect(screen.getByRole('alert')).toHaveTextContent('Email o contraseña incorrectos.')
})

it('LoginForm muestra los avisos forbidden y rate', () => {
  const { rerender } = render(<LoginFormView {...base} state={{ error: 'forbidden' }} />)
  expect(screen.getByRole('alert')).toHaveTextContent('Esta cuenta no tiene acceso al panel.')
  rerender(<LoginFormView {...base} state={{ error: 'rate' }} />)
  expect(screen.getByRole('alert')).toHaveTextContent('Demasiados intentos. Espera unos minutos e inténtalo de nuevo.')
})

it('LoginForm muestra el aviso unavailable', () => {
  render(<LoginFormView {...base} state={{ error: 'unavailable' }} />)
  expect(screen.getByRole('alert')).toHaveTextContent('El servicio no está disponible. Intenta en unos minutos.')
})

it('LoginForm: etiquetas visibles, next oculto y pending deshabilita el botón', () => {
  render(<LoginFormView {...base} next="/admin/x" pending state={null} />)
  expect(screen.getByLabelText('Email')).toBeInTheDocument()
  expect(screen.getByLabelText('Contraseña')).toBeInTheDocument()
  expect(screen.getByRole('button')).toBeDisabled()
  expect(document.querySelector('input[name="next"]')).toHaveValue('/admin/x')
  expect(screen.queryByRole('alert')).toBeNull()
})

it('LoginForm sin backend: aviso y formulario deshabilitado', () => {
  render(<LoginFormView {...base} disabled state={null} />)
  expect(screen.getByRole('status')).toHaveTextContent('El backend no está configurado.')
  expect(screen.getByRole('button')).toBeDisabled()
})

it('safeAdminNext acepta rutas de admin', () => {
  expect(safeAdminNext('/admin')).toBe('/admin')
  expect(safeAdminNext('/admin/fotos?x=1')).toBe('/admin/fotos?x=1')
})

it.each(['//evil.com', '/admin//evil.com', 'https://evil.com', '/\\evil.com', '/administracion', '/admin\n', '/admin\\x', null, undefined, ''])(
  'safeAdminNext rechaza %j',
  (v) => {
    expect(safeAdminNext(v as string | null | undefined)).toBe('/admin')
  },
)
