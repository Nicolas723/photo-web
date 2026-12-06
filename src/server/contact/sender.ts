import 'server-only'
import type { ContactInput } from '@/lib/contact/validate'

export type ContactMessage = Omit<ContactInput, 'website'>

export interface ContactSender {
  send(msg: ContactMessage): Promise<void>
}

/** Sin proveedor configurado (desarrollo): solo registra metadatos, nunca el contenido. */
const consoleSender: ContactSender = {
  async send(msg) {
    console.info('[contacto] nuevo mensaje (sin proveedor de email)', { projectType: msg.projectType, length: msg.message.length })
  },
}

/**
 * Resend sin dominio propio: el remitente es `onboarding@resend.dev` y el destinatario debe ser el
 * email de la cuenta de Resend (`CONTACT_TO_EMAIL`). La respuesta va a la persona que escribió (`reply_to`).
 */
export function resendSender(apiKey: string, to: string, fetchImpl: typeof fetch = fetch): ContactSender {
  return {
    async send(msg) {
      const subject = `Nuevo mensaje de ${msg.name}${msg.projectType ? ` · ${msg.projectType}` : ''}`
      const text = [
        `Nombre: ${msg.name}`,
        `Email: ${msg.email}`,
        msg.projectType ? `Tipo de proyecto: ${msg.projectType}` : null,
        '',
        msg.message,
      ]
        .filter((l) => l !== null)
        .join('\n')
      const res = await fetchImpl('https://api.resend.com/emails', {
        method: 'POST',
        headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ from: 'Formulario web <onboarding@resend.dev>', to: [to], reply_to: msg.email, subject, text }),
      })
      if (!res.ok) throw new Error(`resend-${res.status}`)
    },
  }
}

export function getContactSender(env: NodeJS.ProcessEnv = process.env): ContactSender {
  const key = env.RESEND_API_KEY?.trim()
  const to = env.CONTACT_TO_EMAIL?.trim()
  return key && to ? resendSender(key, to) : consoleSender
}
