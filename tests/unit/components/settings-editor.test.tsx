import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, it, vi } from 'vitest'

vi.mock('@/app/admin/(panel)/ajustes/actions', () => ({ saveSettingsDraft: vi.fn(), saveGalleryLimit: vi.fn() }))
vi.mock('@/app/admin/(panel)/textos/actions', () => ({ saveAboutDraft: vi.fn(), saveContactDraft: vi.fn() }))

import { PhotoPickerDialog } from '@/components/admin/PhotoPicker'
import { SettingsEditorView, type SettingsInitial } from '@/components/admin/SettingsEditor'

const lt = (es: string, en = '') => ({ es, en })
const initial: SettingsInitial = {
  siteName: 'Corte',
  enabledLocales: ['es', 'en'],
  nav: { work: lt('Trabajo', 'Work'), about: lt('Sobre mí'), contact: lt('Contacto'), cta: lt('Escríbeme') },
  footer: { tagline: lt('Luz'), email: 'a@b.cl', phone: '', location: lt('Santiago') },
  social: [{ label: 'Instagram', url: 'https://instagram.com/x' }],
}
const noop = () => {}

it('español siempre activo: casilla marcada y desactivada; inglés opcional', () => {
  render(<SettingsEditorView initial={{ ...initial, enabledLocales: ['es'] }} state={null} pending={false} action={noop} />)
  const es = screen.getByRole('checkbox', { name: /Español/ })
  expect(es).toBeChecked()
  expect(es).toBeDisabled()
  const en = screen.getByRole('checkbox', { name: 'Inglés' })
  expect(en).not.toBeChecked()
  expect(en).toBeEnabled()
})

it('los valores enviados sobreviven a un error', () => {
  render(
    <SettingsEditorView
      initial={initial}
      state={{
        ok: false,
        errors: { form: 'Hay datos que no son válidos.', 'footer.email': 'Correo no válido.' },
        values: { siteName: 'Otro nombre', footer_email: 'mal', social: JSON.stringify([{ label: 'X', url: 'http://x' }]) },
      }}
      pending={false}
      action={noop}
    />,
  )
  expect(screen.getByLabelText('Nombre del sitio')).toHaveValue('Otro nombre')
  const email = screen.getByLabelText('Correo')
  expect(email).toHaveValue('mal')
  expect(email).toHaveAttribute('aria-invalid', 'true')
  expect(screen.getByLabelText(/Dirección https de la red 1/)).toHaveValue('http://x')
  expect(screen.getByRole('checkbox', { name: 'Inglés' })).not.toBeChecked()
})

it('redes: añadir está limitado a 10', async () => {
  const many = Array.from({ length: 10 }, (_, i) => ({ label: `R${i}`, url: `https://x.test/${i}` }))
  render(<SettingsEditorView initial={{ ...initial, social: many }} state={null} pending={false} action={noop} />)
  await userEvent.click(screen.getByRole('button', { name: 'Añadir red' }))
  expect(screen.getAllByLabelText(/Nombre de la red/)).toHaveLength(10)
})

it('PhotoPicker: miniaturas 480 webp, filtro por proyecto y devuelve PhotoRef con el alt', async () => {
  const onPick = vi.fn()
  const photos = [
    { photoId: 'p1', name: 'a.jpg', alt: { es: 'Muro', en: 'Wall' }, projects: [{ id: 'A', title: 'Alfa' }] },
    { photoId: 'p2', name: 'b.jpg', alt: { es: '' }, projects: [{ id: 'B', title: 'Beta' }] },
  ]
  render(<PhotoPickerDialog photos={photos} mediaBaseUrl="https://m.test" onPick={onPick} onClose={vi.fn()} />)
  expect(screen.getByRole('dialog', { name: 'Elegir foto' })).toBeInTheDocument()
  expect(document.querySelector('img')).toHaveAttribute('src', 'https://m.test/p/p1/480.webp')
  await userEvent.selectOptions(screen.getByLabelText('Proyecto'), 'B')
  expect(screen.queryByRole('button', { name: 'Elegir Muro' })).toBeNull()
  await userEvent.selectOptions(screen.getByLabelText('Proyecto'), '')
  await userEvent.click(screen.getByRole('button', { name: 'Elegir Muro' }))
  expect(onPick).toHaveBeenCalledWith({ photoId: 'p1', alt: { es: 'Muro', en: 'Wall' } })
})
