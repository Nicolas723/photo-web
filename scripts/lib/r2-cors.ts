// Reglas CORS del bucket privado: el navegador sube el original con PUT presignado y lo lee con GET.

export function buildCorsRules(siteUrl: string | undefined) {
  const origins = ['http://localhost:3000', 'http://localhost:3100']
  if (siteUrl) {
    try {
      const origin = new URL(siteUrl).origin
      if (!origins.includes(origin)) origins.push(origin)
    } catch {
      // SITE_URL inválida: se ignora y quedan solo los orígenes locales.
    }
  }
  return [
    {
      AllowedOrigins: origins,
      AllowedMethods: ['PUT', 'GET'],
      AllowedHeaders: ['content-type'],
      MaxAgeSeconds: 3600,
    },
  ]
}
