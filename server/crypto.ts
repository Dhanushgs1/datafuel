// AES-256-GCM encryption for marketplace tokens stored in the database.
import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto'
import { ENCRYPTION_KEY } from './config.ts'

export function encrypt(plain: string): string {
  const iv = randomBytes(12)
  const c = createCipheriv('aes-256-gcm', ENCRYPTION_KEY, iv)
  const body = Buffer.concat([c.update(plain, 'utf8'), c.final()])
  return [iv, c.getAuthTag(), body].map((b) => b.toString('base64')).join('.')
}

export function decrypt(sealed: string): string {
  const [iv, tag, body] = sealed.split('.').map((s) => Buffer.from(s, 'base64'))
  const d = createDecipheriv('aes-256-gcm', ENCRYPTION_KEY, iv)
  d.setAuthTag(tag)
  return Buffer.concat([d.update(body), d.final()]).toString('utf8')
}
