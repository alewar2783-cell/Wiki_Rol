import { unstable_rethrow } from "next/navigation";
import type { NextRequest } from "next/server";
import { getMyJournals } from "@/server/queries/offline-own";
import { getOfflineAccount } from "@/server/queries/offline";

// Mis diarios para usar sin internet (T6a, NFR-04c). Son datos (JSON): nunca HTML. Solo lo de quien pregunta, donde es
// jugador; si no tiene nada, la lista va vacía. 304 = lo que el dispositivo tiene sigue igual. 401 = sin sesión: el
// dispositivo borra todo. 503 = no se pudo averiguar: el dispositivo no borra nada.

const headers = { "cache-control": "private, no-store", "x-content-type-options": "nosniff" };

export async function GET(request: NextRequest) {
  try {
    const account = await getOfflineAccount();
    if (!account) return new Response(null, { status: 401, headers });
    const answer = await getMyJournals(account);
    const saved = request.nextUrl.searchParams.get("version");
    if (saved === answer.version) return new Response(null, { status: 304, headers });
    return Response.json(answer, { headers });
  } catch (error) {
    unstable_rethrow(error);
    return new Response(null, { status: 503, headers });
  }
}
