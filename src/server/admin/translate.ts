import 'server-only'
import { generateText } from 'ai'

/** Modelo rápido y barato, enrutado por AI Gateway (cadena "proveedor/modelo"). */
export const TRANSLATION_MODEL = 'anthropic/claude-haiku-5.5'
export const MAX_TRANSLATE_CHARS = 5000

export type TranslateError = 'unavailable' | 'empty' | 'too-long' | 'session' | 'failed'
export type TranslateResult = { ok: true; text: string } | { ok: false; error: TranslateError }

const INSTRUCTIONS = [
  'Traduce al inglés el texto que recibes, con la voz de un fotógrafo de autor: sobria, precisa, sin adornos.',
  'Conserva los nombres propios, las cifras y los saltos de línea tal como están.',
  'Devuelve solo la traducción, sin comillas, comentarios ni explicaciones.',
].join(' ')

/** Hay credenciales de AI Gateway (clave de API, o token OIDC dentro de Vercel). */
export function translationAvailable(): boolean {
  return Boolean(process.env.AI_GATEWAY_API_KEY || process.env.VERCEL_OIDC_TOKEN)
}

async function gatewayGenerate(prompt: string): Promise<string> {
  const { text } = await generateText({ model: TRANSLATION_MODEL, instructions: INSTRUCTIONS, prompt })
  return text
}

type Deps = { generate?: (prompt: string) => Promise<string> }

/** Traduce al inglés. Lanza si el modelo falla o devuelve vacío. */
export async function translateToEnglish(text: string, deps: Deps = {}): Promise<string> {
  const out = (await (deps.generate ?? gatewayGenerate)(text)).trim()
  if (!out) throw new Error('respuesta vacía del modelo')
  return out
}

/** Valida, traduce y nunca lanza. En el registro va solo el mensaje del error, nunca el texto. */
export async function runTranslation(text: string, deps: Deps & { available?: () => boolean } = {}): Promise<TranslateResult> {
  const trimmed = text.trim()
  if (!trimmed) return { ok: false, error: 'empty' }
  if (trimmed.length > MAX_TRANSLATE_CHARS) return { ok: false, error: 'too-long' }
  if (!(deps.available ?? translationAvailable)()) return { ok: false, error: 'unavailable' }
  try {
    return { ok: true, text: await translateToEnglish(trimmed, deps) }
  } catch (e) {
    console.error('[admin] la traducción automática falló', e instanceof Error ? e.name : 'error')
    return { ok: false, error: 'failed' }
  }
}
