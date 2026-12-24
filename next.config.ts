import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  // Solo en desarrollo: abajo a la izquierda taparía la barra de crear de la lista
  devIndicators: { position: "bottom-right" },
  images: {
    // Fotos de perfil de Google (login, F0 paso 2)
    remotePatterns: [new URL("https://lh3.googleusercontent.com/**")],
  },
  partialPrefetching: true,
  experimental: {
    // `next build` empieza siempre de cero. Con la caché de la compilación anterior (Vercel la guarda entre publicaciones),
    // Turbopack dejó pasar el CSS viejo al cambiar globals.css junto con theme-tokens.css. Cuesta unos 6 segundos.
    turbopackFileSystemCacheForBuild: false,
    // Las imágenes del editor (F2.5) se suben ya comprimidas a WebP; 6 MB deja margen
    // para la imagen (máx. 5 MB, límite del bucket) más su miniatura
    serverActions: { bodySizeLimit: "6mb" },
  },
  async headers() {
    return [
      {
        // El permiso para una IA no se puede mostrar dentro de otra web: evita que hagan tocar «Permitir» sin querer
        source: "/oauth/consent",
        headers: [{ key: "Content-Security-Policy", value: "frame-ancestors 'none'" }],
      },
      {
        // Los íconos de página: la dirección lleva la huella del contenido (?v=), así que se guardan para siempre
        source: "/iconos-pagina.svg",
        headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }],
      },
      {
        // Las piezas con que se dibuja un atlas (scripts/mapas): casi nunca cambian
        source: "/piezas-mapa/:file*",
        headers: [{ key: "Cache-Control", value: "public, max-age=604800" }],
      },
      {
        // El navegador siempre revisa si hay un service worker nuevo, o una app sin conexión nueva
        source: "/:file(sw.js|sin-conexion/version.js)",
        headers: [{ key: "Cache-Control", value: "no-cache, no-store, must-revalidate" }],
      },
    ];
  },
  async redirects() {
    return [
      // La pantalla «Sin conexión» de antes de la T6a pregunta por esta dirección para saber si volvió la red. Se puede sacar
      // en marzo de 2027, cuando ya no quede ningún celular con esa versión
      { source: "/sin-conexion.html", destination: "/manifest.webmanifest", permanent: false },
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
