import { render } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { DraftThemeBridge } from '@/components/motion/DraftThemeBridge'
import { CORTE_PRESET } from '@/theme/presets'

const tokens = { ...CORTE_PRESET, scenes: { ...CORTE_PRESET.scenes, grafito: { ...CORTE_PRESET.scenes.grafito, accent: '#00ff00' } } }
const send = (data: unknown, origin = window.location.origin, source: MessageEventSource | null = window.parent) =>
  window.dispatchEvent(new MessageEvent('message', { data, origin, source }))
const accent = () => document.documentElement.style.getPropertyValue('--grafito-accent')

afterEach(() => document.documentElement.removeAttribute('style'))

describe('DraftThemeBridge', () => {
  it('aplica los tokens del mismo origen y del padre', () => {
    render(<DraftThemeBridge />)
    send({ type: 'corte:theme', tokens })
    expect(accent()).toBe('#00ff00')
  })
  it('ignora otro origen, otra fuente y otro tipo', () => {
    render(<DraftThemeBridge />)
    send({ type: 'corte:theme', tokens }, 'https://evil.example')
    send({ type: 'corte:theme', tokens }, window.location.origin, new MessageChannel().port1)
    send({ type: 'otro', tokens })
    expect(accent()).toBe('')
  })
})
