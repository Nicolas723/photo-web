import { act, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { MotionProvider, useMotion } from '@/components/motion/MotionProvider'
import { CurtainProvider } from '@/components/motion/Curtain'
import { TransitionLink } from '@/components/motion/TransitionLink'
import { mockMatchMedia } from '../helpers'

const push = vi.fn()
vi.mock('next/navigation', () => ({
  usePathname: () => '/',
  useRouter: () => ({ push, prefetch: vi.fn() }),
}))

function Providers({ children, intensity = 'normal' as const }: { children: ReactNode; intensity?: 'normal' | 'expressive' | 'none' }) {
  return (
    <MotionProvider intensity={intensity}>
      <CurtainProvider>{children}</CurtainProvider>
    </MotionProvider>
  )
}

beforeEach(() => push.mockReset())

describe('useMotion', () => {
  it('respeta reduced motion aunque la intensidad sea expresiva', () => {
    mockMatchMedia(true)
    const { result } = renderHook(() => useMotion(), {
      wrapper: ({ children }) => <MotionProvider intensity="expressive">{children}</MotionProvider>,
    })
    expect(result.current.curtain).toBe(false)
    expect(result.current.scale).toBe(0)
  })

  it('reacciona cuando cambia la preferencia del sistema', () => {
    const set = mockMatchMedia(false)
    const { result } = renderHook(() => useMotion(), {
      wrapper: ({ children }) => <MotionProvider intensity="normal">{children}</MotionProvider>,
    })
    expect(result.current.curtain).toBe(true)
    act(() => set(true))
    expect(result.current.curtain).toBe(false)
  })
})

describe('TransitionLink', () => {
  it('deja pasar ctrl+clic al navegador', () => {
    mockMatchMedia(true)
    render(<Providers><TransitionLink href="/trabajo">ir</TransitionLink></Providers>)
    fireEvent.click(screen.getByText('ir'), { ctrlKey: true })
    expect(push).not.toHaveBeenCalled()
  })

  it('sin cortina navega directo', async () => {
    mockMatchMedia(true)
    render(<Providers><TransitionLink href="/trabajo">ir</TransitionLink></Providers>)
    fireEvent.click(screen.getByText('ir'))
    await waitFor(() => expect(push).toHaveBeenCalledWith('/trabajo'))
  })

  it('dos clics seguidos: solo navega al último', async () => {
    mockMatchMedia(true)
    render(
      <Providers>
        <TransitionLink href="/trabajo">a</TransitionLink>
        <TransitionLink href="/contacto">b</TransitionLink>
      </Providers>,
    )
    fireEvent.click(screen.getByText('a'))
    fireEvent.click(screen.getByText('b'))
    await waitFor(() => expect(push).toHaveBeenCalledWith('/contacto'))
    expect(push).not.toHaveBeenCalledWith('/trabajo')
  })

  it('si el último clic es a la página actual, se queda en ella', async () => {
    mockMatchMedia(true)
    render(
      <Providers>
        <TransitionLink href="/trabajo">a</TransitionLink>
        <TransitionLink href="/">actual</TransitionLink>
      </Providers>,
    )
    fireEvent.click(screen.getByText('a'))
    fireEvent.click(screen.getByText('actual'))
    await new Promise((r) => setTimeout(r, 20))
    expect(push).not.toHaveBeenCalled()
  })

  it('enlace a la misma ruta con hash no cubre ni hace push', async () => {
    mockMatchMedia(true)
    render(<Providers><TransitionLink href="/#seccion">x</TransitionLink></Providers>)
    fireEvent.click(screen.getByText('x'))
    await new Promise((r) => setTimeout(r, 20))
    expect(push).not.toHaveBeenCalled()
  })

  it('enlace a la misma ruta con query no cubre ni hace push', async () => {
    mockMatchMedia(true)
    render(<Providers><TransitionLink href="/?categoria=eventos">x</TransitionLink></Providers>)
    fireEvent.click(screen.getByText('x'))
    await new Promise((r) => setTimeout(r, 20))
    expect(push).not.toHaveBeenCalled()
  })

  it('la cortina existe y es decorativa', () => {
    mockMatchMedia(false)
    const { container } = render(<Providers>x</Providers>)
    expect(container.querySelector('[data-curtain]')).toHaveAttribute('aria-hidden', 'true')
  })
})
