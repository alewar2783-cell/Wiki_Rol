import type { NextRequest } from "next/server";
import { UUID } from "@/lib/theme/schema";
import { getWorldContext } from "@/server/queries/worlds";
import { getAudioSignedUrl } from "@/server/storage/audio";

// Una dirección estable para cada audio (como la de las imágenes). Una URL firmada de Storage cambia en
// cada pedido y vence a la hora; esta pide una nueva cada vez. El permiso lo decide PostgreSQL
// (can_read_asset): sin permiso (bloque oculto, otro mundo…) la respuesta es 404.
// El service worker (public/sw.js) llama a esta ruta ANTES de servir un audio guardado: por eso nunca se
// cachea el redireccionamiento.

export async function GET(
  _request: NextRequest,
  ctx: RouteContext<"/w/[worldSlug]/audio/[assetId]">,
) {
  const { worldSlug, assetId } = await ctx.params;
  if (!UUID.test(assetId)) return new Response(null, { status: 404 });
  const world = await getWorldContext(worldSlug);
  if (!world) return new Response(null, { status: 404 });

  const url = await getAudioSignedUrl(assetId);
  if (!url) return new Response(null, { status: 404 });
  return new Response(null, {
    status: 302,
    headers: { location: url, "cache-control": "private, no-store" },
  });
}
