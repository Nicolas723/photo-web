import { render, screen } from '@testing-library/react'
import { expect, it } from 'vitest'
import { UsageMeter } from '@/components/admin/UsageMeter'

const GB = 1024 ** 3
const usage = (usedGb: number, writeOps = 100) => ({
  usedBytes: Math.round(usedGb * GB),
  limitBytes: 9 * GB,
  writeOps,
  writeOpsLimit: 900_000,
})

it('formatea "8,1 GB de 9 GB" y las escrituras', () => {
  render(<UsageMeter usage={usage(8.1, 12_345)} />)
  expect(screen.getByText(/8,1 GB de 9 GB/)).toBeInTheDocument()
  expect(screen.getByText(/12\.345 de 900\.000 escrituras este mes/)).toBeInTheDocument()
})

it('85 % muestra el aviso', () => {
  render(<UsageMeter usage={usage(7.65)} />)
  expect(screen.getByRole('status')).toBeInTheDocument()
})

it('aviso también por escrituras', () => {
  render(<UsageMeter usage={usage(1, 800_000)} />)
  expect(screen.getByRole('status')).toBeInTheDocument()
})

it('10 % no muestra el aviso', () => {
  render(<UsageMeter usage={usage(0.9)} />)
  expect(screen.queryByRole('status')).toBeNull()
})

it('explica el bloqueo y enlaza a Cloudflare', () => {
  render(<UsageMeter usage={usage(1)} />)
  expect(screen.getByText(/se bloquean las subidas/i)).toBeInTheDocument()
  expect(screen.getByRole('link', { name: /Revisar lecturas en Cloudflare/ })).toHaveAttribute(
    'href',
    'https://dash.cloudflare.com/?to=/:account/r2/overview',
  )
})

it('barras con role meter/progressbar accesible', () => {
  render(<UsageMeter usage={usage(4.5)} />)
  expect(screen.getAllByRole('meter')).toHaveLength(2)
})

it('al 100 % dice que las subidas están bloqueadas, no "cerca"', () => {
  render(<UsageMeter usage={usage(9)} />)
  expect(screen.getByRole('status')).toHaveTextContent('Has llegado al límite: las subidas están bloqueadas')
  expect(screen.getByRole('status')).not.toHaveTextContent(/cerca/)
})
