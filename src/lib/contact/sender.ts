import type { ContactInput } from './validate'

export interface ContactSender {
  send(msg: Omit<ContactInput, 'website'>): Promise<void>
}

/** Fase 2: registra el mensaje en el servidor. El proveedor de email llega en la Fase 6. */
const consoleSender: ContactSender = {
  async send(msg) {
    console.info('[contacto] nuevo mensaje', { name: msg.name, email: msg.email, projectType: msg.projectType, length: msg.message.length })
  },
}

export function getContactSender(): ContactSender {
  return consoleSender
}
