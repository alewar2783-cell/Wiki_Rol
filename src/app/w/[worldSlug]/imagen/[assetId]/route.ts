import type { NextRequest } from "next/server";
import { UUID } from "@/lib/theme/schema";
import { getImageUrls } from "@/server/queries/assets";
import { getWorldContext } from "@/server/queries/worlds";

// Una dirección estable para las imágenes del tema (el fondo) y de los íconos de página. Una URL firmada directa vence a
// la hora y rompería la página abierta; esta pide una nueva cada vez. El permiso lo decide PostgreSQL (can_read_asset):
// si la sesión no puede leer la imagen (página oculta, otro mundo…), no hay URL y la respuesta es 404.

export async function GET(
  request: NextRequest,
  ctx: RouteContext<"/w/[worldSlug]/imagen/[assetId]">,
) {
  const { worldSlug, assetId } = await ctx.params;
  if (!UUID.test(assetId)) return new Response(null, { status: 404 });
  const world = await getWorldContext(worldSlug);
  if (!world) return new Response(null, { status: 404 });

  const image = (await getImageUrls([assetId]))[assetId];
  if (!image) return new Response(null, { status: 404 });

  const target = request.nextUrl.searchParams.get("t") === "thumb" ? image.thumbUrl : image.url;
  return new Response(null, {
    status: 302,
    headers: { location: target, "cache-control": "private, max-age=300" },
  });
}
