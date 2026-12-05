import { expect, it } from 'vitest'
import { swipeDirection, wrapIndex } from '@/lib/gallery/nav'

it('wrapIndex', () => {
  expect(wrapIndex(-1, 5)).toBe(4)
  expect(wrapIndex(5, 5)).toBe(0)
  expect(wrapIndex(2, 5)).toBe(2)
  expect(wrapIndex(0, 0)).toBe(0)
})

it('swipe', () => {
  expect(swipeDirection(-80, 10)).toBe('next')
  expect(swipeDirection(80, 10)).toBe('prev')
  expect(swipeDirection(30, 0)).toBeNull()
  expect(swipeDirection(-80, 120)).toBeNull()
})
