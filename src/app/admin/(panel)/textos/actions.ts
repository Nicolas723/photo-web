'use server'

import { saveTextDraft } from '@/server/admin/text-save'
import { parseAboutForm, parseContactForm, type TextFormState } from '@/server/admin/texts'

export async function saveAboutDraft(_prev: TextFormState, formData: FormData): Promise<TextFormState> {
  return saveTextDraft('about', formData, parseAboutForm)
}

export async function saveContactDraft(_prev: TextFormState, formData: FormData): Promise<TextFormState> {
  return saveTextDraft('contact', formData, parseContactForm)
}
