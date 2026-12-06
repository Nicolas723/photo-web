import { cleanup, fireEvent, render } from '@testing-library/react'
import { useRef } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { useDialog } from '@/components/ui/useDialog'

function Probe({ onClose }: { onClose: () => void }) {
  const ref = useRef<HTMLDivElement>(null)
  useDialog(ref, onClose)
  return <div ref={ref}><button>x</button></div>
}

afterEach(cleanup)

describe('useDialog: Escape', () => {
  it('cierra con Escape', () => {
    const onClose = vi.fn()
    render(<Probe onClose={onClose} />)
    fireEvent.keyDown(document.body, { key: 'Escape' })
    expect(onClose).toHaveBeenCalledTimes(1)
  })
  it('no cierra si otro control ya gestionó la tecla (defaultPrevented)', () => {
    const onClose = vi.fn()
    render(<Probe onClose={onClose} />)
    const e = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })
    e.preventDefault()
    document.body.dispatchEvent(e)
    expect(onClose).not.toHaveBeenCalled()
  })
})
