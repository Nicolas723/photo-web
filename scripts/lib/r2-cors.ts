// Reglas CORS del bucket privado: el navegador sube el original con PUT presignado y lo lee con GET.

function originsFor(siteUrl: string | undefined): string[] {
  const origins = ['http://localhost:3000', 'http://localhost:3100']
  if (siteUrl) {
    try {
      const origin = new URL(siteUrl).origin
      if (!origins.includes(origin)) origins.push(origin)
    } catch {
      // SITE_URL inválida: se ignora y quedan solo los orígenes locales.
    }
  }
  return origins
}

/** Bucket público: solo el PUT firmado del video del hero (content-type y cache-control firmados). */
export function buildPublicCorsRules(siteUrl: string | undefined) {
  return [{ AllowedOrigins: originsFor(siteUrl), AllowedMethods: ['PUT'], AllowedHeaders: ['content-type', 'cache-control'], MaxAgeSeconds: 3600 }]
}

export function buildCorsRules(siteUrl: string | undefined) {
  const origins = originsFor(siteUrl)
  return [
    {
      AllowedOrigins: origins,
      AllowedMethods: ['PUT', 'GET'],
      AllowedHeaders: ['content-type'],
      MaxAgeSeconds: 3600,
    },
  ]
}
