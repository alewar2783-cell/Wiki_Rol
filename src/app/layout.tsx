import type { Metadata, Viewport } from "next";
import { Cinzel, Inter, JetBrains_Mono } from "next/font/google";
import { AudioPlayerHost } from "@/components/audio/audio-player-host";
import { ServiceWorkerRegister } from "@/components/pwa/service-worker-register";
import { es } from "@/i18n/es";
import { themeFontClassNames } from "./fonts";
import "./globals.css";

// Tipografías por defecto (DESIGN §2.3). Cada mundo elige las suyas entre las de ./fonts (THEME-04).
const cinzel = Cinzel({ variable: "--font-cinzel", subsets: ["latin"] });
const inter = Inter({ variable: "--font-inter", subsets: ["latin"] });
const jetbrainsMono = JetBrains_Mono({ variable: "--font-jetbrains-mono", subsets: ["latin"] });

export const metadata: Metadata = {
  title: es.app.name,
  description: es.app.tagline,
  // Las wikis de campaña nunca deben aparecer en buscadores (PERMISSIONS F-17)
  robots: { index: false, follow: false },
};

// Color de la barra del navegador y de la app instalada (el fondo del tema por defecto)
export const viewport: Viewport = { themeColor: "#14161c" };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="es"
      className={`${cinzel.variable} ${inter.variable} ${jetbrainsMono.variable} ${themeFontClassNames} h-full antialiased`}
    >
      <body className="min-h-full">
        {children}
        {/* El único reproductor de audio: el layout raíz no se desmonta al navegar (F8a, AUD-03) */}
        <AudioPlayerHost />
        {/* Registra el service worker (audio, mapas y pantalla de sin conexión) en todas las pantallas */}
        <ServiceWorkerRegister />
      </body>
    </html>
  );
}
