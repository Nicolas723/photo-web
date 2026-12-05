import 'server-only'
import { randomBytes } from 'node:crypto'

/** 16 bytes aleatorios en base64url: 22 caracteres URL-safe. */
export function generateToken(): string {
  return randomBytes(16).toString('base64url')
}
