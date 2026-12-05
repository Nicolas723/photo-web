import { render, screen } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import { ContactFormView } from '@/components/contact/ContactForm'

const types = [{ es: 'Boda o evento' }, { es: 'Arquitectura' }]

it('etiquetas visibles y honeypot fuera del orden de tabulación', () => {
  render(<ContactFormView projectTypes={types} locale="es" state={null} pending={false} action={vi.fn()} />)
  expect(screen.getByLabelText('Nombre')).toBeInTheDocument()
  expect(screen.getByLabelText('Email')).toHaveAttribute('type', 'email')
  expect(screen.getByLabelText('Mensaje')).toBeInTheDocument()
  const honeypot = document.querySelector('input[name="website"]')!
  expect(honeypot).toHaveAttribute('tabindex', '-1')
})

it('errores junto al campo, aria-invalid y valores conservados', () => {
  const state = {
    ok: false as const,
    errors: { email: 'invalid' as const },
    values: { name: 'Ana', email: 'x', projectType: 'Arquitectura', message: 'Hola, quiero cotizar.', website: '' },
  }
  render(<ContactFormView projectTypes={types} locale="es" state={state} pending={false} action={vi.fn()} />)
  const email = screen.getByLabelText('Email')
  expect(email).toHaveAttribute('aria-invalid', 'true')
  expect(email).toHaveValue('x')
  const errId = email.getAttribute('aria-describedby')!
  expect(document.getElementById(errId)).toHaveTextContent(/email válido/i)
  expect(screen.getByLabelText('Nombre')).toHaveValue('Ana')
  expect(screen.getByLabelText('Mensaje')).toHaveValue('Hola, quiero cotizar.')
})

it('enviando deshabilita el botón', () => {
  render(<ContactFormView projectTypes={types} locale="es" state={null} pending action={vi.fn()} />)
  expect(screen.getByRole('button', { name: /enviando/i })).toBeDisabled()
})

it('éxito muestra el agradecimiento', () => {
  render(<ContactFormView projectTypes={types} locale="en" state={{ ok: true }} pending={false} action={vi.fn()} />)
  expect(screen.getByRole('status')).toHaveTextContent(/thank you/i)
})
