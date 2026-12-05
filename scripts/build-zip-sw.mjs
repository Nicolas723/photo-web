// Genera public/g-zip-sw.js (service worker del ZIP) empaquetando client-zip y la lógica de src/lib/gallery.
import { build } from 'esbuild'

await build({
  entryPoints: ['src/lib/gallery/zip-sw.ts'],
  outfile: 'public/g-zip-sw.js',
  bundle: true,
  minify: true,
  format: 'iife',
  target: 'es2020',
  platform: 'browser',
  banner: { js: '/* Generado por scripts/build-zip-sw.mjs: no editar. */' },
})
