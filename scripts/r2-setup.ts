// Aplica CORS al bucket privado de R2. Idempotente. Uso: npm run r2:setup
import { PutBucketCorsCommand } from '@aws-sdk/client-s3'
import { getServerEnv } from '@/server/env'
import { r2Client } from '@/server/r2'
import { buildCorsRules } from './lib/r2-cors'

async function main() {
  const env = getServerEnv()
  if (!env) throw new Error('Faltan variables de entorno: revisa .env.local')
  await r2Client().send(
    new PutBucketCorsCommand({
      Bucket: env.r2.privateBucket,
      CORSConfiguration: { CORSRules: buildCorsRules(process.env.SITE_URL) },
    }),
  )
  console.log(`CORS aplicado a ${env.r2.privateBucket}`)
}

main().catch((e) => {
  console.error(`Error en r2:setup (${e instanceof Error ? e.name : 'desconocido'}): ${e instanceof Error ? e.message : e}`)
  process.exit(1)
})
