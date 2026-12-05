# Sitio de fotografía — "Corte"

Portafolio público y galerías privadas para un fotógrafo de eventos, arquitectura e inspiración.
Diseño: [`docs/superpowers/specs/2026-12-04-sitio-fotografo-design.md`](docs/superpowers/specs/2026-12-04-sitio-fotografo-design.md) ·
Hoja de ruta: [`docs/superpowers/plans/2026-12-04-hoja-de-ruta.md`](docs/superpowers/plans/2026-12-04-hoja-de-ruta.md)

> Estado: **Fase 2 (sitio público)**. Inicio, Trabajo, Proyecto, Sobre mí y Contacto funcionan con contenido de muestra; aún no hay base de datos, panel ni galerías privadas.

## Requisitos

- Node.js 24 o superior (probado con 26)
- npm

## Instalación

```bash
npm install
npm run samples                   # descarga y procesa 40 fotos de muestra (public/samples, fuera de git)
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

## Variables de entorno

Ninguna en esta fase. Supabase, Cloudflare R2 y el resto llegan en la Fase 3.

## Cómo editar el tema

Todo lo visual sale de **design tokens**; los componentes nunca usan colores sueltos.

- **Preset por defecto:** `src/theme/presets.ts` (`CORTE_PRESET`). Ahí están los colores de las dos escenas (`grafito` y `papel`), el par tipográfico, el tamaño base, el radio, el espaciado, el ancho máximo, la intensidad de animación y la marca.
- **Validación:** `src/theme/schema.ts`. Cualquier valor inválido (hex mal formado, tamaño fuera de rango…) se ignora y se usa el del preset, sin romper el sitio (`src/theme/resolve.ts`).
- **Escenas:** cada sección se envuelve en `<Scene name="grafito" | "papel">`. Dentro, usa las clases semánticas `bg-bg`, `bg-surface`, `text-text`, `text-muted`, `text-accent`, `border-line` y `.display` para titulares.
- **Tipografías:** pares en `src/theme/font-pairs.ts`; las familias se cargan en `src/theme/fonts.ts`.
- **Movimiento:** `none | subtle | normal | expressive` (`src/theme/motion.ts`). `prefers-reduced-motion` siempre desactiva cortina, marquees, cursor y parallax.

Desde la Fase 4 todo esto se edita en el panel con vista previa en vivo.

## Idiomas

Español en `/`, inglés en `/en/...`. Si un texto no tiene versión en inglés, se muestra en español. Los idiomas activos se configuran en `src/content/seed.ts` (`ENABLED_LOCALES`); si el inglés está apagado, `/en/...` redirige a la página en español.

## Contenido de muestra

Mientras no exista la base de datos (Fase 3), todo el contenido sale de `src/content/`:

- `seed-projects.ts`: los 6 proyectos (categoría, escena, textos es/en, ficha técnica, vista de galería por defecto y vistas habilitadas).
- `seed-pages.ts`: secciones del inicio (en orden), Sobre mí y Contacto.
- `seed.ts`: ajustes generales (nombre, menú, pie, redes, idiomas activos).
- `sample-photos.json`: generado por `npm run samples`.

Los títulos aceptan saltos de línea (`\n`) para controlar cómo se parten en las animaciones por líneas.

## Galerías

Cada proyecto elige su vista por defecto y cuáles puede usar el visitante: `grid` (cuadrícula), `masonry` (collage), `justified` (filas), `list` (lista con EXIF), `carousel` y `filmstrip` (tira). El lightbox (zoom, teclado, gestos) está siempre disponible y la presentación a pantalla completa se habilita por proyecto. La vista activa queda en la URL (`?vista=`).
