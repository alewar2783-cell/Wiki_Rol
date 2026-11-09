import type { NextRequest } from "next/server";
import { UUID } from "@/lib/theme/schema";
import { getWorldContext } from "@/server/queries/worlds";
import { getMapImageUrls } from "@/server/storage/map-images";

// Una dirección estable para la imagen de cada mapa o capa (como la de audio). Una URL firmada de Storage cambia en
// cada pedido y vence a la hora; esta pide una nueva cada vez. `?t=thumb` devuelve la miniatura. El permiso lo decide
// PostgreSQL (can_read_asset): sin permiso (mapa oculto, otro mundo…) la respuesta es 404.
// El service worker (public/sw.js) llama a esta ruta ANTES de servir una imagen guardada: por eso nunca se
// cachea el redireccionamiento.

export async function GET(
  request: NextRequest,
  ctx: RouteContext<"/w/[worldSlug]/mapa/[assetId]">,
) {
  const { worldSlug, assetId } = await ctx.params;
  if (!UUID.test(assetId)) return new Response(null, { status: 404 });
  const world = await getWorldContext(worldSlug);
  if (!world) return new Response(null, { status: 404 });

  const urls = await getMapImageUrls(assetId);
  if (!urls) return new Response(null, { status: 404 });
  const thumb = request.nextUrl.searchParams.get("t") === "thumb";
  return new Response(null, {
    status: 302,
    headers: { location: thumb ? urls.thumbUrl : urls.url, "cache-control": "private, no-store" },
  });
}
