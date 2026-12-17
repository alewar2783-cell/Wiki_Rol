import { pwaIconResponse } from "@/lib/pwa/icon";

// Ícono de la app instalada (lo pide el manifest, src/app/manifest.ts).
export function GET() {
  return pwaIconResponse(192, false);
}
