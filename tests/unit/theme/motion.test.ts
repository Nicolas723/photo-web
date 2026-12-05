import { expect, it } from 'vitest'
import { motionConfig } from '@/theme/motion'

it('reduced motion gana sobre expresiva', () => {
  expect(motionConfig('expressive', true)).toEqual({ scale: 0, curtain: false, marquee: false, cursor: false, parallax: false })
})

it('none apaga todo', () => {
  expect(motionConfig('none', false)).toEqual({ scale: 0, curtain: false, marquee: false, cursor: false, parallax: false })
})

it.each([
  ['subtle', { scale: 0.6, curtain: true, marquee: false, cursor: false, parallax: false }],
  ['normal', { scale: 1, curtain: true, marquee: true, cursor: true, parallax: false }],
  ['expressive', { scale: 1.3, curtain: true, marquee: true, cursor: true, parallax: true }],
] as const)('%s', (i, expected) => {
  expect(motionConfig(i, false)).toEqual(expected)
})
