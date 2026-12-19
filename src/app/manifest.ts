import type { MetadataRoute } from "next";
import { es } from "@/i18n/es";

// Lo que Chrome necesita para ofrecer «Instalar app» (F12d, NFR-04b). Colores: el fondo del tema por defecto.
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: es.app.name,
    short_name: es.app.name,
    description: es.app.tagline,
    start_url: "/", // si ya entraste, el proxy te lleva a tu panel; si no, al login
    display: "standalone",
    lang: "es",
    theme_color: "#090f1a",
    background_color: "#090f1a",
    icons: [
      { src: "/pwa-icon-192", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/pwa-icon-512", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/pwa-icon-maskable", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
