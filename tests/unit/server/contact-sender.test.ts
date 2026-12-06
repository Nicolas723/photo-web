import { describe, expect, it, vi } from 'vitest'
import { getContactSender, resendSender } from '@/server/contact/sender'

const msg = { name: 'Ana', email: 'ana@example.com', projectType: 'Boda', message: 'Hola, quiero una sesión.' }

describe('remitente de contacto', () => {
  it('envía a Resend con el destinatario configurado y responde a quien escribió', async () => {
    const fetchImpl = vi.fn(async () => new Response('{}', { status: 200 }))
    await resendSender('re_test', 'foto@example.com', fetchImpl as unknown as typeof fetch).send(msg)
    expect(fetchImpl).toHaveBeenCalledOnce()
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toBe('https://api.resend.com/emails')
    expect((init.headers as Record<string, string>).Authorization).toBe('Bearer re_test')
    const body = JSON.parse(String(init.body))
    expect(body.to).toEqual(['foto@example.com'])
    expect(body.reply_to).toBe('ana@example.com')
    expect(body.from).toContain('onboarding@resend.dev')
    expect(body.text).toContain('Hola, quiero una sesión.')
  })

  it('lanza si Resend responde con error', async () => {
    const fetchImpl = vi.fn(async () => new Response('{}', { status: 403 }))
    await expect(resendSender('re_test', 'foto@example.com', fetchImpl as unknown as typeof fetch).send(msg)).rejects.toThrow('resend-403')
  })

  it('sin clave o sin destinatario usa el registro en consola, sin red', async () => {
    const info = vi.spyOn(console, 'info').mockImplementation(() => {})
    const fetchSpy = vi.spyOn(globalThis, 'fetch')
    await getContactSender({ RESEND_API_KEY: 're_x' } as unknown as NodeJS.ProcessEnv).send(msg)
    await getContactSender({ CONTACT_TO_EMAIL: 'a@b.cl' } as unknown as NodeJS.ProcessEnv).send(msg)
    expect(fetchSpy).not.toHaveBeenCalled()
    expect(JSON.stringify(info.mock.calls)).not.toContain('Hola')
    info.mockRestore()
    fetchSpy.mockRestore()
  })
})
