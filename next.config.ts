import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  images: {
    // Fotos de perfil de Google (login, F0 paso 2)
    remotePatterns: [new URL("https://lh3.googleusercontent.com/**")],
  },
  partialPrefetching: true,
  experimental: {
    // Las imágenes del editor (F2.5) se suben ya comprimidas a WebP; 6 MB deja margen
    // para la imagen (máx. 5 MB, límite del bucket) más su miniatura
    serverActions: { bodySizeLimit: "6mb" },
  },
  async headers() {
    return [
      {
        // El navegador siempre revisa si hay un service worker nuevo
        source: "/sw.js",
        headers: [{ key: "Cache-Control", value: "no-cache, no-store, must-revalidate" }],
      },
    ];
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
