// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { buildCorsRules } from '../../../scripts/lib/r2-cors'

describe('buildCorsRules', () => {
  it('incluye localhost y el origen de SITE_URL sin duplicar', () => {
    const [rule] = buildCorsRules('https://corte.example.com/ruta')
    expect(rule.AllowedOrigins).toEqual(['http://localhost:3000', 'http://localhost:3100', 'https://corte.example.com'])
    expect(rule.AllowedMethods).toEqual(['PUT', 'GET'])
    expect(rule.AllowedHeaders).toEqual(['content-type'])
    expect(rule.MaxAgeSeconds).toBe(3600)
  })
  it('sin SITE_URL solo usa localhost', () => {
    expect(buildCorsRules(undefined)[0].AllowedOrigins).toHaveLength(2)
  })
  it('ignora una SITE_URL inválida', () => {
    expect(buildCorsRules('no es url')[0].AllowedOrigins).toHaveLength(2)
  })
})

import { buildPublicCorsRules } from '../../../scripts/lib/r2-cors'
describe('buildPublicCorsRules', () => {
  it('solo PUT, con cache-control permitido', () => {
    const [rule] = buildPublicCorsRules(undefined)
    expect(rule.AllowedMethods).toEqual(['PUT'])
    expect(rule.AllowedHeaders).toEqual(['content-type', 'cache-control'])
  })
})
