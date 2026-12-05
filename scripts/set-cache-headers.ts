// Añade Cache-Control inmutable a los derivados públicos ya subidos (p/**) que no lo tienen.
// Idempotente: los objetos que ya tienen la cabecera se saltan. Uso: npm run media:cache-headers
import {
  CopyObjectCommand,
  HeadObjectCommand,
  ListObjectsV2Command,
  type ListObjectsV2CommandOutput,
} from '@aws-sdk/client-s3'
import { getServerEnv } from '@/server/env'
import { PUBLIC_CACHE_CONTROL } from '@/server/media/keys'
import { recordWriteOps } from '@/server/media/usage'
import { r2Client } from '@/server/r2'
import { createSupabaseAdminClient } from '@/server/supabase'

async function main() {
  const env = getServerEnv()
  if (!env) throw new Error('Faltan variables de entorno: revisa .env.local')
  const bucket = env.r2.publicBucket
  const s3 = r2Client()
  const admin = createSupabaseAdminClient()

  let listed = 0
  let skipped = 0
  let updated = 0
  let listCalls = 0
  let token: string | undefined
  try {
    do {
      const page: ListObjectsV2CommandOutput = await s3.send(
        new ListObjectsV2Command({ Bucket: bucket, Prefix: 'p/', ContinuationToken: token }),
      )
      listCalls++
      for (const obj of page.Contents ?? []) {
        if (!obj.Key) continue
        listed++
        const head = await s3.send(new HeadObjectCommand({ Bucket: bucket, Key: obj.Key }))
        if (head.CacheControl === PUBLIC_CACHE_CONTROL) {
          skipped++
          continue
        }
        // Misma clave con metadatos reemplazados: se conserva el tipo y los metadatos propios.
        await s3.send(
          new CopyObjectCommand({
            Bucket: bucket,
            Key: obj.Key,
            CopySource: `${bucket}/${obj.Key.split('/').map(encodeURIComponent).join('/')}`,
            MetadataDirective: 'REPLACE',
            ContentType: head.ContentType,
            Metadata: head.Metadata,
            CacheControl: PUBLIC_CACHE_CONTROL,
          }),
        )
        updated++
      }
      token = page.IsTruncated ? page.NextContinuationToken : undefined
    } while (token)
  } finally {
    // Copias y listados son operaciones de clase A en R2.
    await recordWriteOps(admin, updated + listCalls)
  }

  console.log(`Objetos públicos revisados: ${listed}`)
  console.log(`Actualizados con Cache-Control: ${updated}`)
  console.log(`Ya tenían la cabecera (sin cambios): ${skipped}`)
  console.log(`Operaciones de escritura registradas: ${updated + listCalls}`)
}

main().catch((e) => {
  console.error(
    `Error en media:cache-headers (${e instanceof Error ? e.name : 'desconocido'}): ${e instanceof Error ? e.message : e}`,
  )
  process.exit(1)
})
