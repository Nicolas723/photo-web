import { cleanup, fireEvent, render } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ModalDialog } from '@/components/ui/ModalDialog'

const showModal = vi.fn(function (this: HTMLDialogElement) {
  this.setAttribute('open', '')
})

beforeEach(() => {
  showModal.mockClear()
  HTMLDialogElement.prototype.showModal = showModal
  HTMLDialogElement.prototype.close = function (this: HTMLDialogElement) {
    this.removeAttribute('open')
  }
})
afterEach(cleanup)

describe('ModalDialog: evento close', () => {
  it('con escape=false lo vuelve a abrir (Chromium cierra con la 2.ª pulsación de Escape)', () => {
    const onClose = vi.fn()
    const { container } = render(
      <ModalDialog labelledBy="t" onClose={onClose} escape={false}>
        <h2 id="t">x</h2>
      </ModalDialog>,
    )
    const d = container.querySelector('dialog')!
    expect(showModal).toHaveBeenCalledTimes(1)
    d.removeAttribute('open')
    fireEvent(d, new Event('close'))
    expect(showModal).toHaveBeenCalledTimes(2)
    expect(d.hasAttribute('open')).toBe(true)
    expect(onClose).not.toHaveBeenCalled()
  })

  it('con escape=true llama a onClose', () => {
    const onClose = vi.fn()
    const { container } = render(
      <ModalDialog labelledBy="t" onClose={onClose}>
        <h2 id="t">x</h2>
      </ModalDialog>,
    )
    const d = container.querySelector('dialog')!
    d.removeAttribute('open')
    fireEvent(d, new Event('close'))
    expect(onClose).toHaveBeenCalledTimes(1)
    expect(showModal).toHaveBeenCalledTimes(1)
  })

  it('al desmontar no reabre ni llama a onClose', () => {
    const onClose = vi.fn()
    const { container, unmount } = render(
      <ModalDialog labelledBy="t" onClose={onClose} escape={false}>
        <h2 id="t">x</h2>
      </ModalDialog>,
    )
    const d = container.querySelector('dialog')!
    unmount()
    fireEvent(d, new Event('close'))
    expect(showModal).toHaveBeenCalledTimes(1)
    expect(onClose).not.toHaveBeenCalled()
  })
})
