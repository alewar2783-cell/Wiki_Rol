import type { Metadata, Viewport } from "next";
import { AudioPlayerHost } from "@/components/audio/audio-player-host";
import { OfflineSync } from "@/components/offline/offline-sync";
import { ServiceWorkerRegister } from "@/components/pwa/service-worker-register";
import { es } from "@/i18n/es";
import { fontClassNames } from "./fonts";
import "./globals.css";

export const metadata: Metadata = {
  title: es.app.name,
  description: es.app.tagline,
  // Las wikis de campaña nunca deben aparecer en buscadores (PERMISSIONS F-17)
  robots: { index: false, follow: false },
};

// Color de la barra del navegador y de la app instalada (el fondo del tema por defecto)
export const viewport: Viewport = { themeColor: "#090f1a" };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="es" className={`${fontClassNames} h-full antialiased`}>
      <body className="min-h-full">
        {children}
        {/* El único reproductor de audio: el layout raíz no se desmonta al navegar (F8a, AUD-03) */}
        <AudioPlayerHost />
        {/* Registra el service worker (audio, mapas y pantalla de sin conexión) en todas las pantallas */}
        <ServiceWorkerRegister />
        {/* Comprueba las páginas guardadas para leer sin internet (T4), si esta persona prendió la opción */}
        <OfflineSync />
      </body>
    </html>
  );
}
