// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { runTranslation, translateToEnglish, translationAvailable } from '@/server/admin/translate'

const SECRET = 'texto privado del fotógrafo'

describe('translateToEnglish', () => {
  it('devuelve el texto del modelo recortado', async () => {
    const generate = vi.fn(async () => '  Hello world \n')
    expect(await translateToEnglish('Hola mundo', { generate })).toBe('Hello world')
    expect(generate).toHaveBeenCalledOnce()
  })
})

describe('runTranslation', () => {
  const ok = { available: () => true }

  it('texto vacío → empty', async () => {
    const generate = vi.fn()
    expect(await runTranslation('   ', { ...ok, generate })).toEqual({ ok: false, error: 'empty' })
    expect(generate).not.toHaveBeenCalled()
  })

  it('más de 5000 caracteres → too-long', async () => {
    const generate = vi.fn()
    expect(await runTranslation('a'.repeat(5001), { ...ok, generate })).toEqual({ ok: false, error: 'too-long' })
    expect(generate).not.toHaveBeenCalled()
  })

  it('sin clave → unavailable', async () => {
    const generate = vi.fn()
    expect(await runTranslation('Hola', { available: () => false, generate })).toEqual({ ok: false, error: 'unavailable' })
    expect(generate).not.toHaveBeenCalled()
  })

  it('éxito → texto traducido', async () => {
    expect(await runTranslation('Hola', { ...ok, generate: async () => ' Hi ' })).toEqual({ ok: true, text: 'Hi' })
  })

  it('el modelo falla → failed, registrado sin el texto', async () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {})
    const generate = async () => {
      throw new Error('boom')
    }
    expect(await runTranslation(SECRET, { ...ok, generate })).toEqual({ ok: false, error: 'failed' })
    expect(spy).toHaveBeenCalled()
    expect(JSON.stringify(spy.mock.calls)).not.toContain(SECRET)
    spy.mockRestore()
  })

  it('respuesta vacía del modelo → failed', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    expect(await runTranslation('Hola', { ...ok, generate: async () => '  ' })).toEqual({ ok: false, error: 'failed' })
  })
})

describe('translationAvailable', () => {
  const saved = { k: process.env.AI_GATEWAY_API_KEY, o: process.env.VERCEL_OIDC_TOKEN }
  beforeEach(() => {
    delete process.env.AI_GATEWAY_API_KEY
    delete process.env.VERCEL_OIDC_TOKEN
  })
  afterEach(() => {
    if (saved.k) process.env.AI_GATEWAY_API_KEY = saved.k
    if (saved.o) process.env.VERCEL_OIDC_TOKEN = saved.o
  })
  it('depende de la clave o del token OIDC', () => {
    expect(translationAvailable()).toBe(false)
    process.env.AI_GATEWAY_API_KEY = 'x'
    expect(translationAvailable()).toBe(true)
    delete process.env.AI_GATEWAY_API_KEY
    process.env.VERCEL_OIDC_TOKEN = 'y'
    expect(translationAvailable()).toBe(true)
  })
})
