import { unstable_rethrow } from "next/navigation";
import type { NextRequest } from "next/server";
import { UUID } from "@/lib/theme/schema";
import { getOfflineAccount, getReadingCopy } from "@/server/queries/offline";

// La copia de lectura de una página, para leerla sin internet (T4, NFR-04c). Son datos (JSON): nunca HTML.
// 404 = no hay copia para esta persona, sin decir por qué (oculta, inexistente, una ficha, el GM…). 401 = sin sesión: el
// dispositivo borra todo. 503 = no se pudo averiguar: el dispositivo no borra nada.

const headers = { "cache-control": "private, no-store", "x-content-type-options": "nosniff" };

export async function GET(
  _request: NextRequest,
  ctx: RouteContext<"/w/[worldSlug]/copia/[pageId]">,
) {
  const { worldSlug, pageId } = await ctx.params;
  try {
    const account = await getOfflineAccount();
    if (!account) return new Response(null, { status: 401, headers });
    const id = pageId.toLowerCase();
    const copy = UUID.test(id) ? await getReadingCopy(account, worldSlug, id) : null;
    if (!copy) return new Response(null, { status: 404, headers });
    return Response.json(copy, { headers });
  } catch (error) {
    unstable_rethrow(error);
    return new Response(null, { status: 503, headers });
  }
}
