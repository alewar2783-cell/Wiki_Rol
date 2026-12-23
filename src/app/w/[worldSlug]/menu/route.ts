import { unstable_rethrow } from "next/navigation";
import type { NextRequest } from "next/server";
import { getWorldMenu } from "@/server/queries/world-menu";
import { getWorldContext } from "@/server/queries/worlds";

// El menú del mundo, aparte de la página (T8). Son datos (JSON), con los permisos de quien pregunta.
// 404 = el mundo no existe o no es miembro: la misma respuesta (PERMISSIONS F-20). 503 = no se pudo leer.

const headers = { "cache-control": "private, no-store", "x-content-type-options": "nosniff" };

export async function GET(_request: NextRequest, ctx: RouteContext<"/w/[worldSlug]/menu">) {
  const { worldSlug } = await ctx.params;
  try {
    const world = await getWorldContext(worldSlug);
    if (!world) return new Response(null, { status: 404, headers });
    return Response.json(await getWorldMenu(world), { headers });
  } catch (error) {
    unstable_rethrow(error);
    return new Response(null, { status: 503, headers });
  }
}
