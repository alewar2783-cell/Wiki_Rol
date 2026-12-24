import { unstable_rethrow } from "next/navigation";
import type { NextRequest } from "next/server";
import { sheetImages } from "@/lib/offline/copy-images";
import { getMySheets } from "@/server/queries/offline-own";
import { getOfflineAccount, weighImages } from "@/server/queries/offline";

// Mis fichas para usar sin internet (T6a, NFR-04c). Son datos (JSON): nunca HTML. Solo lo de quien pregunta, donde es
// jugador; si no tiene nada, la lista va vacía. 304 = lo que el dispositivo tiene sigue igual. 401 = sin sesión: el
// dispositivo borra todo. 503 = no se pudo averiguar: el dispositivo no borra nada.

const headers = { "cache-control": "private, no-store", "x-content-type-options": "nosniff" };

export async function GET(request: NextRequest) {
  try {
    const account = await getOfflineAccount();
    if (!account) return new Response(null, { status: 401, headers });
    const answer = await getMySheets(account);
    // Cuánto van a ocupar sus imágenes, antes de bajar nada (T6e)
    if (request.nextUrl.searchParams.get("medir") === "1") {
      const images = [...(await weighImages(answer.copies.flatMap(sheetImages))).values()];
      return Response.json({ account, images }, { headers });
    }
    const saved = request.nextUrl.searchParams.get("version");
    if (saved === answer.version) return new Response(null, { status: 304, headers });
    return Response.json(answer, { headers });
  } catch (error) {
    unstable_rethrow(error);
    return new Response(null, { status: 503, headers });
  }
}
