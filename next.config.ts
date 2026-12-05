import type { NextConfig } from "next";
import { seoHeaders } from "./src/lib/seo/headers";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  // La fuente de la marca de agua se lee con fs en tiempo de ejecución: hay que incluirla en la traza.
  outputFileTracingIncludes: {
    '/api/admin/photos/[id]/process': ['./src/server/media/fonts/**'],
    '/api/admin/galleries/[id]/previews': ['./src/server/media/fonts/**'],
  },
  headers: async () => seoHeaders(),
  experimental: {
    globalNotFound: true,
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
