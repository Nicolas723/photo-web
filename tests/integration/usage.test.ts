// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { getUsage, recordWriteOps } from '@/server/media/usage'
import { integrationEnv } from './helpers'

const env = integrationEnv()

describe.skipIf(!env)('uso de R2', () => {
  it('getUsage devuelve los límites por defecto y valores numéricos', async () => {
    const u = await getUsage(env!.admin)
    expect(u.limitBytes).toBe(9_663_676_416)
    expect(u.writeOpsLimit).toBe(900_000)
    expect(typeof u.usedBytes).toBe('number')
    expect(typeof u.writeOps).toBe('number')
  })
  it('recordWriteOps suma exactamente 1', async () => {
    const before = await getUsage(env!.admin)
    await recordWriteOps(env!.admin, 1)
    const after = await getUsage(env!.admin)
    expect(after.writeOps).toBe(before.writeOps + 1)
  })
})
