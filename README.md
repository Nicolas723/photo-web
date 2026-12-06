# Sitio de fotografía — "Corte"

Portafolio público, panel de administración y galerías privadas para un fotógrafo de eventos, arquitectura e inspiración.

- **Sitio público** en español e inglés: inicio, trabajo (proyectos con seis vistas de galería, lightbox y presentación), "Sobre mí" y contacto. Todo lo visual (colores, tipografías, animación) sale de un tema editable.
- **Panel** en `/admin`: el fotógrafo gestiona proyectos, fotos, portada, tema, textos y ajustes sin tocar código, con borrador y vista previa.
- **Galerías privadas** en `/g/…`: entrega de sesiones a clientes con código de acceso, marca de agua, descargas, favoritas y registro de actividad.

La documentación de entrega (accesos, despliegue y decisiones del proyecto) se entrega aparte.

## Stack

Next.js 16 (App Router) · React 19 · TypeScript · Tailwind v4 · Supabase (Postgres, RLS, autenticación) · Cloudflare R2 (S3) · sharp · Vitest · Playwright.

## Requisitos

- Node.js 24 o superior (probado con 26)
- npm

## Instalación

```bash
npm install
npm run samples                   # descarga y procesa 40 fotos de muestra (public/samples, fuera de git; la semilla usa 39)
npx playwright install chromium   # solo para las pruebas end-to-end
npm run dev                       # http://localhost:3000
```

El repositorio incluye `.npmrc` con `legacy-peer-deps=true` porque `eslint-config-next` aún declara peers de ESLint 9.

## Scripts

| Script | Qué hace |
|---|---|
| `npm run dev` | Servidor de desarrollo |
| `npm run build` / `npm start` | Build y servidor de producción |
| `npm run lint` | ESLint |
| `npm run typecheck` | TypeScript sin emitir |
| `npm test` | Pruebas unitarias (Vitest) |
| `npm run samples` | Descarga fotos de muestra y genera sus derivados AVIF/WebP + blur |
| `npm run test:e2e` | Pruebas en navegador (Playwright; construye y levanta el sitio en el puerto 3100) |
| `npm run test:integration` | Pruebas de integración contra Supabase y R2 reales (requieren `.env.local`) |
| `npm run db:push` | Aplica las migraciones de `supabase/migrations` a la base de datos |
| `npm run r2:setup` | Configura el CORS de R2: bucket privado (subida de originales) y público (subida del video del inicio) |
| `npm run media:cache-headers` | Pone la cabecera de caché larga a las fotos públicas ya subidas |
| `npm run admin:create -- <correo>` | Da permisos de administrador a un usuario ya creado en Supabase |
| `npm run build:zip-sw` | Genera el service worker de las descargas ZIP (se ejecuta solo antes de `build`) |
| `npm run seed:import` | Importa el contenido de muestra a Supabase y R2 (ver advertencia abajo) |

## Variables de entorno

Copia `.env.example` a `.env.local` (no se sube a git) y rellena cada valor. Sin las variables de Supabase y R2 el sitio usa el contenido de muestra de `src/content/`. Las variables `NEXT_PUBLIC_*` se incrustan al compilar: si las cambias en producción hay que volver a desplegar.

| Variable | Qué es | Dónde obtenerla |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Dirección del proyecto Supabase | Supabase → Project Settings → API Keys (Project URL) |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Clave publicable (segura en el navegador) | Supabase → Project Settings → API Keys |
| `SUPABASE_SECRET_KEY` | Clave secreta, solo servidor | Supabase → Project Settings → API Keys |
| `SUPABASE_DB_URL` | Conexión directa a la base, para migraciones | Supabase → Connect → Session pooler → URI |
| `R2_ACCOUNT_ID` | Identificador de la cuenta de Cloudflare | Cloudflare → R2 → Overview |
| `R2_ACCESS_KEY_ID` | Usuario del token de R2 | Al crear el Account API token |
| `R2_SECRET_ACCESS_KEY` | Contraseña del token de R2 (se muestra una sola vez) | Al crear el Account API token |
| `R2_PUBLIC_BUCKET` | Nombre del bucket público | El que creaste en R2 para las fotos públicas |
| `R2_PRIVATE_BUCKET` | Nombre del bucket privado | El que creaste en R2 para originales y galerías privadas |
| `NEXT_PUBLIC_MEDIA_BASE_URL` | URL pública de las fotos | Cloudflare → bucket público → Settings → Public Development URL (`https://pub-….r2.dev`) |
| `SITE_URL` | Dirección pública del sitio, sin barra final (canonical, hreflang, sitemap, robots) | `http://localhost:3000` en local; en producción, la dirección del sitio |

Las claves secretas nunca se suben al repositorio. En producción se cargan en el panel de variables de entorno del proveedor de alojamiento.

## Base de datos

El esquema (tablas, permisos RLS y límites de uso) vive en `supabase/migrations/`. Para aplicarlo:

```bash
npm run db:push
```

## Primer arranque con backend

Hazlo en este orden:

1. **`.env.local`**: rellena las 11 variables (tabla anterior).
2. **`npm run db:push`**: crea las tablas.
3. **`npm run r2:setup`**: configura el CORS del bucket privado. Necesita un token de R2 con permiso para configurar buckets; un Account API token normal de lectura/escritura de objetos responde `AccessDenied`. En ese caso aplícalo a mano en Cloudflare → R2 → bucket privado → Settings → CORS Policy con este JSON:

   ```json
   [{"AllowedOrigins":["http://localhost:3000","http://localhost:3100"],"AllowedMethods":["GET","PUT"],"AllowedHeaders":["content-type"],"MaxAgeSeconds":3600}]
   ```

   Al publicar el sitio, añade ahí también el origen de producción (por ejemplo `https://tu-sitio.vercel.app`).

   El **bucket público** también necesita CORS para subir el video del inicio. Si `r2:setup` responde `AccessDenied`, aplícalo a mano en Cloudflare → R2 → bucket público → Settings → CORS Policy con este JSON (y añade el origen de producción cuando exista):

   ```json
   [{"AllowedOrigins":["http://localhost:3000","http://localhost:3100"],"AllowedMethods":["PUT"],"AllowedHeaders":["content-type","cache-control"],"MaxAgeSeconds":3600}]
   ```
4. **Crear el usuario** en Supabase → Authentication → Users → Add user, y luego **`npm run admin:create -- <correo>`**. Deja **desactivados los registros**: Authentication → Sign In / Providers → "Allow new users to sign up" apagado. Las cuentas de administrador se crean solo a mano.
5. **`npm run seed:import`**: sube los 6 proyectos de muestra (39 fotos) a Supabase y R2.

> **Advertencia: `seed:import` pisa las ediciones.** Importa los proyectos por `slug` (si existen los sobrescribe), reemplaza por completo los ajustes del sitio (`site_settings`) y, en cada proyecto de muestra, borra y vuelve a crear todas sus filas de fotos: se pierden también la lista de fotos del proyecto, su orden y los textos alternativos y pies de cada foto. Ejecútalo solo en el primer arranque; si lo repites después de que el fotógrafo haya editado contenido, esos cambios se pierden.

Inicia sesión en `http://localhost:3000/admin/login`.

Más cosas que conviene saber:

- **`npm run media:cache-headers`**: añade a las fotos públicas ya subidas la cabecera de caché larga (`Cache-Control: public, max-age=31536000, immutable`). Las fotos nuevas ya se suben con ella; el script solo hace falta para fotos subidas antes de este cambio. Se puede repetir sin riesgo: salta las que ya la tienen.
- **La URL `r2.dev` de las fotos** es la dirección pública gratuita de Cloudflare: no pasa por su CDN y tiene límite de peticiones. Sirve para un tráfico moderado; con un dominio propio en el bucket sería más rápida (ver la documentación de entrega).
- **Las ediciones hechas directamente en Supabase tardan hasta cerca de una hora en verse** en el sitio, por la caché de contenido. El botón "Publicar" del panel la refresca al instante.

## Panel del fotógrafo

Entra en `/admin/login` con tu correo y contraseña. El menú lateral tiene siete secciones:

- **Resumen**: el medidor de uso (almacenamiento y escrituras de R2 del mes) y los límites, que puedes cambiar ahí mismo.
- **Proyectos**: crea, edita, ordena, destaca, publica y borra proyectos. Dentro de cada uno, la pestaña **Fotos** permite subir varias fotos a la vez, ordenarlas, escribir el texto alternativo (obligatorio en español para publicar), elegir la portada, quitarlas del proyecto o borrarlas.
- **Galerías**: las galerías privadas para clientes (ver más abajo).
- **Inicio**: el constructor de la portada. Añade, ordena y edita las secciones.
- **Tema**: colores, tipografías, tamaños y animación, con vista previa en vivo.
- **Textos**: las páginas "Sobre mí" y "Contacto".
- **Ajustes**: datos del sitio, menú, pie de página, redes sociales, idiomas activos y límite de fotos por galería.

### Borrador y publicar

Los cambios de **Inicio, Tema, Textos y Ajustes** se guardan primero como **borrador**: el sitio público no cambia. Mientras haya cambios sin publicar aparece una barra con **Publicar** (los muestra al instante a todo el mundo) y **Descartar** (vuelve a lo publicado). La vista previa del panel enseña el sitio con el borrador aplicado. Los **proyectos** funcionan distinto: se publican con la casilla "Publicado" del propio proyecto, y un proyecto nuevo nace como borrador.

### Límites de uso

El medidor del Resumen avisa cuando te acercas a los topes gratuitos de R2. Al llegar al límite, el panel rechaza las subidas nuevas y te dice qué hacer: borrar fotos que no uses, subir el límite en "Resumen" o esperar al mes siguiente.

## Límites de uso de R2

El plan gratuito de R2 tiene topes y el servidor **rechaza las subidas** que los superarían:

- Almacenamiento: **9 GB** (el plan gratis da 10 GB; queda margen).
- Escrituras: **900 000 operaciones al mes** (el plan gratis da 1 millón).

Los valores están en la tabla `site_settings` (`storage_limit_bytes` y `write_ops_limit`) y se pueden cambiar ahí. El medidor está en el panel (Resumen). Las lecturas públicas (ver fotos) no se cuentan; el límite de 10 millones de lecturas al mes se vigila en el panel de Cloudflare.

## Supabase gratuito se pausa

Supabase Free pausa los proyectos tras cerca de una semana sin actividad. Con el backend configurado y el proyecto en pausa, **las peticiones de contenido fallan** (el sitio no recurre a la muestra: esa solo se usa cuando faltan las variables de entorno). Para reactivarlo: supabase.com → tu proyecto → Restore project. Más detalle en la documentación de entrega.

## Pruebas

| Comando | Qué cubre |
|---|---|
| `npm test` | Unitarias (Vitest, jsdom) |
| `npm run test:integration` | Contra Supabase y R2 reales; necesita `.env.local`. Limpian lo que crean |
| `npx playwright test --project=chromium` | Extremo a extremo en escritorio (levanta el sitio en el puerto 3100) |
| `npx playwright test --project=mobile` | Extremo a extremo en móvil |
| `npm run lint` y `npm run typecheck` | ESLint y TypeScript |

Ejecuta un solo proyecto de Playwright a la vez y con el puerto 3100 libre.

## Despliegue

El sitio se despliega en Vercel importando el repositorio de GitHub, con las variables de entorno cargadas **antes** del primer despliegue. La guía paso a paso (variables, CORS de los buckets, comprobaciones, correo del formulario de contacto y reglas de seguridad) está en la documentación de entrega, que se entrega aparte.

## Cómo editar el tema

Todo lo visual sale de **design tokens**; los componentes nunca usan colores sueltos.

- **Preset por defecto:** `src/theme/presets.ts` (`CORTE_PRESET`). Ahí están los colores de las dos escenas (`grafito` y `papel`), el par tipográfico, el tamaño base, el radio, el espaciado, el ancho máximo, la intensidad de animación y la marca.
- **Validación:** `src/theme/schema.ts`. Cualquier valor inválido (hex mal formado, tamaño fuera de rango…) se ignora y se usa el del preset, sin romper el sitio (`src/theme/resolve.ts`).
- **Escenas:** cada sección se envuelve en `<Scene name="grafito" | "papel">`. Dentro, usa las clases semánticas `bg-bg`, `bg-surface`, `text-text`, `text-muted`, `text-accent`, `border-line` y `.display` para titulares.
- **Tipografías:** pares en `src/theme/font-pairs.ts`; las familias se cargan en `src/theme/fonts.ts`. Ver "Tipografías y licencias" más abajo.
- **Marca (logo y favicon):** en **Tema → Marca** se sube el logo (PNG, WebP o SVG, hasta 1 MB; se guarda como WebP) y, si quieres, otro para la escena clara; si falta, se usa el de la escena oscura. El logo sustituye al nombre del sitio en la cabecera y conserva sus colores. El **favicon** es un PNG casi cuadrado de al menos 180 px (se generan 32, 180 y 512 px). Como el resto del tema, se guarda como borrador hasta pulsar **Publicar**.
- **Movimiento:** `none | subtle | normal | expressive` (`src/theme/motion.ts`). `prefers-reduced-motion` siempre desactiva cortina, marquees, cursor y parallax.

Todo esto también se edita en el panel (sección Tema) con vista previa en vivo.

## Tipografías y licencias

- **Thunder** (titulares y subtítulos, variantes LC Medium y Bold): fuente gratuita (freeware) de Rajesh Rajput. Su licencia está en `src/theme/fonts/thunder/License.pdf`; los archivos `.woff2` se sirven desde el propio sitio.
- **Archivo** (texto): licencia SIL Open Font License (OFL), cargada con `next/font/google`.
- Otras familias de los pares del tema (Fraunces, Inter Tight, Anton, JetBrains Mono) también son OFL.

## Idiomas

Español en `/`, inglés en `/en/...`. Los textos en inglés se escriben a mano en el panel; si uno no tiene versión en inglés, se muestra en español. Con el backend configurado, los idiomas activos se eligen en **Ajustes** del panel; `src/content/seed.ts` (`ENABLED_LOCALES`) solo se aplica en modo muestra. Si el inglés está desactivado, `/en/...` responde 404 (no redirige).

## Contenido de muestra

Sin variables de entorno (o como semilla para `npm run seed:import`), el contenido sale de `src/content/`:

- `seed-projects.ts`: los 6 proyectos (categoría, escena, textos es/en, ficha técnica, vista de galería por defecto y vistas habilitadas).
- `seed-pages.ts`: secciones del inicio (en orden), Sobre mí y Contacto.
- `seed.ts`: ajustes generales (nombre, menú, pie, redes, idiomas activos).
- `sample-photos.json`: generado por `npm run samples`.

Los títulos aceptan saltos de línea (`\n`) para controlar cómo se parten en las animaciones por líneas.

## Galerías

Cada proyecto elige su vista por defecto y cuáles puede usar el visitante: `grid` (cuadrícula), `masonry` (collage), `justified` (filas), `list` (lista con EXIF), `carousel` y `filmstrip` (tira). El lightbox (zoom, teclado, gestos) está siempre disponible y la presentación a pantalla completa se habilita por proyecto. La vista activa queda en la URL (`?vista=`).

## Galerías privadas

Para entregar las fotos de una sesión a un cliente sin que nada quede público. Se gestionan en el panel, en **Galerías**.

### Crear una galería

1. **Galerías → Nueva galería.** Escribe el nombre del cliente y, si quieres, la fecha de la sesión, la fecha de caducidad, el idioma, la marca de agua, las vistas y los formatos de descarga permitidos. Se crea como borrador.
2. Si dejas la contraseña vacía, el sistema genera un **código de acceso y te lo muestra una sola vez**. Cópialo y guárdalo antes de cerrar el aviso: no se vuelve a ver (si se pierde, usa "Restablecer contraseña" para generar uno nuevo).
3. En la pestaña **Datos** copia el **enlace de la galería** (`/g/…`) y márcala como **Publicada**: hasta entonces el enlace no funciona.
4. Manda al cliente el enlace y el código por separado.

### Estilo, portada y fecha de sesión

- **Estilo:** colores de fondo (liso o **degradado** de dos colores en tres direcciones), de texto y de acento para la galería del cliente. Sin estilo, la galería se ve como siempre.
- **Portada:** una foto de la galería con un texto y su color, a pantalla casi completa. **Solo se ve después de entrar con la contraseña**; la puerta de acceso lleva únicamente los colores.
- **Fecha de la sesión (opcional):** se muestra sobre la portada, escrita en el idioma de la galería ("14 de marzo de 2026").

### Fotos y límite

En la pestaña **Fotos** se suben varias a la vez (arrastrando o con el selector); se ven en una cuadrícula. Cada galería admite un máximo de fotos (50 por defecto); el contador "Fotos de la galería (n/50)" lo muestra. Las fotos de una galería no aparecen en el portafolio ni en ningún sitio público.

### Caducidad

La fecha de caducidad se cuenta en **hora de Colombia**: la galería sigue abierta todo ese día y se cierra al terminar. Pasada la fecha, el cliente ve un aviso de que la galería expiró, con tus datos de contacto. Se puede ampliar la fecha o quitarla en cualquier momento.

### Marca de agua

Si la activas, las previsualizaciones que ve el cliente llevan un **texto** o una **imagen** (un PNG con transparencia de hasta 1 MB, por ejemplo tu logotipo o firma), con posición y opacidad ajustables, y tamaño en el caso de la imagen. **Los originales nunca la llevan.** Si cambias la marca después de subir fotos, aparece el aviso "Previsualizaciones desactualizadas": pulsa **Regenerar previsualizaciones** antes de publicar, para que ninguna foto se vea con la marca anterior o sin marca. En una galería que **ya está publicada**, regenera las previsualizaciones justo después de cambiar la marca de agua.

### Descargas

El cliente puede descargar en tres formatos (tú eliges cuáles permitir): **Para impresión** (JPEG de alta calidad), **Para redes sociales** (ligero) y **Original** (opcional, el archivo tal cual se subió; no se ofrece por defecto). En el visor, el corazón de favorita y un menú compacto de descarga van justo bajo la foto; las miniaturas también llevan su corazón. Una foto se descarga directamente; varias se empaquetan en un **ZIP que se arma en el navegador del cliente**, sin pasar por el servidor. En navegadores que no permiten descargas en streaming el ZIP se arma en memoria y tiene un tope de tamaño; el aviso se muestra en pantalla.

### Favoritas

El cliente puede marcar fotos como favoritas. La primera vez se le pide su nombre, para distinguir a varias personas que comparten el enlace (por ejemplo, una pareja). Cada persona ve solo las suyas, con el filtro "Mis favoritas", y puede descargarlas.

### Actividad

En la pestaña **Actividad** ves los accesos y las descargas (fecha, persona, formato y número de fotos) y cuántas favoritas marcó cada persona, con el total de fotos distintas.

### Pasar al portafolio

En la pestaña Fotos, marca las fotos y pulsa "Pasar al portafolio": eliges un proyecto existente o creas uno nuevo (queda en borrador). Se copian con su original, **sin marca de agua**, y la galería conserva las suyas. Después las editas y publicas como cualquier otra foto del portafolio.

### Borrar una galería

Para borrarla hay que escribir el nombre del cliente. **Se borran la galería, sus fotos y sus archivos en R2, las favoritas y la actividad.** Las copias que ya pasaste al portafolio no se tocan. No se puede deshacer.

### Privacidad

- Todo es privado: las fotos de una galería nunca están en el almacén público.
- Las imágenes y descargas se sirven con **enlaces firmados de corta duración**; un enlace copiado deja de funcionar al poco tiempo. Las previsualizaciones y los enlaces de descarga siguen siendo válidos **hasta 1 hora** después de emitirse; los de un ZIP duran `min(300 s + 10 s × fotos, 1 hora)`.
- El acceso se guarda en una cookie que dura 7 días. **Restablecer la contraseña cierra todas las sesiones abiertas** de esa galería. Para cortar el acceso de un cliente de inmediato, usa **Restablecer contraseña**. Despublicar y volver a publicar la galería **reactiva las sesiones que ya estaban abiertas**.
- La contraseña propia debe tener al menos 10 caracteres.
- Los intentos de contraseña tienen límite: tras varios fallos se pide esperar 15 minutos.

---

Sitio por Nicolas723
