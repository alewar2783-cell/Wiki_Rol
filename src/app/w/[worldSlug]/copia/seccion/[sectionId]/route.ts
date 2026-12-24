import { unstable_rethrow } from "next/navigation";
import type { NextRequest } from "next/server";
import { bareId } from "@/lib/offline/wiki-sections";
import { UUID } from "@/lib/theme/schema";
import { getOfflineAccount, getSectionPart } from "@/server/queries/offline";

// Las páginas de una sección de la Wiki (o las sueltas, o toda: src/lib/offline/wiki-sections.ts), con cuánto ocupa cada una (T6a, NFR-04c), de a tandas: `?desde=<id>` sigue después de
// esa página y `?copias=1` trae también las copias, y `?medir=1`, cuánto van a ocupar sus imágenes. 404 = la sección no está para esta persona (oculta, inexistente, de un
// mundo donde es GM), sin decir por qué. 401 y 503, como en la copia de una página.

const headers = { "cache-control": "private, no-store", "x-content-type-options": "nosniff" };

export async function GET(
  request: NextRequest,
  ctx: RouteContext<"/w/[worldSlug]/copia/seccion/[sectionId]">,
) {
  const { worldSlug, sectionId } = await ctx.params;
  try {
    const account = await getOfflineAccount();
    if (!account) return new Response(null, { status: 401, headers });
    const query = request.nextUrl.searchParams;
    const after = query.get("desde")?.toLowerCase() ?? null;
    const id = sectionId.toLowerCase();
    const part =
      UUID.test(bareId(id)) && (after === null || UUID.test(after))
        ? await getSectionPart(account, worldSlug, id, after, {
            withCopies: query.get("copias") === "1",
            weigh: query.get("medir") === "1",
          })
        : null;
    if (!part) return new Response(null, { status: 404, headers });
    return Response.json(part, { headers });
  } catch (error) {
    unstable_rethrow(error);
    return new Response(null, { status: 503, headers });
  }
}
