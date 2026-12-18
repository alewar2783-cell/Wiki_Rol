import { pwaIconResponse } from "@/lib/pwa/icon";

export const size = { width: 180, height: 180 };
export const contentType = "image/png";

// Ícono para «Agregar a la pantalla de inicio» en los navegadores que usan apple-touch-icon.
export default function AppleIcon() {
  return pwaIconResponse(180, false);
}
