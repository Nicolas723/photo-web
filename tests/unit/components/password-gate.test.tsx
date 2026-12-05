import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { expect, it } from 'vitest'
import { PasswordGate } from '@/components/gallery-private/PasswordGate'

it('muestra el error con role=alert y devuelve el foco al campo', async () => {
  render(<PasswordGate action={async () => ({ error: 'invalid' as const })} locale="es" />)
  const input = screen.getByLabelText('Contraseña')
  expect(input).toHaveAttribute('autocomplete', 'current-password')
  fireEvent.change(input, { target: { value: 'mala' } })
  fireEvent.submit(input.closest('form')!)
  const alert = await screen.findByRole('alert')
  await waitFor(() => expect(alert).toHaveTextContent('Contraseña incorrecta.'))
  expect(input).toHaveFocus()
})

it('en inglés usa los textos en inglés', async () => {
  render(<PasswordGate action={async () => ({ error: 'rate' as const })} locale="en" />)
  const input = screen.getByLabelText('Password')
  fireEvent.submit(input.closest('form')!)
  await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('Too many attempts'))
})

it('no muestra el nombre del cliente y localiza el aviso de servicio', async () => {
  render(<PasswordGate action={async () => ({ error: 'unavailable' as const })} locale="es" />)
  expect(screen.getByRole('heading')).toHaveTextContent('Galería privada')
  fireEvent.submit(screen.getByLabelText('Contraseña').closest('form')!)
  await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('No se pudo comprobar la contraseña'))
})
