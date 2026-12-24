import { unstable_rethrow } from "next/navigation";
import type { NextRequest } from "next/server";
import { countUnread } from "@/server/queries/notifications";

// Cuántos avisos sin leer hay, para la campana. Va por acá y no por una acción del servidor: las acciones salen de a una, y abrir un panel tenía que esperar a esta.
// 404 = el mundo no existe o no es miembro: la misma respuesta (PERMISSIONS F-20). 503 = no se pudo leer.

const headers = { "cache-control": "private, no-store", "x-content-type-options": "nosniff" };

export async function GET(_request: NextRequest, ctx: RouteContext<"/w/[worldSlug]/avisos">) {
  const { worldSlug } = await ctx.params;
  try {
    const found = await countUnread(worldSlug);
    if (found === null) return new Response(null, { status: 404, headers });
    return Response.json(found, { headers });
  } catch (error) {
    unstable_rethrow(error);
    return new Response(null, { status: 503, headers });
  }
}
