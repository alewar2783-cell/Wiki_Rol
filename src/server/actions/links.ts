"use server";

import { z } from "zod";
import { formatValue } from "@/components/infobox/infobox-view";
import type { Crumb } from "@/lib/links/mentions";
import { getImageUrls } from "@/server/queries/assets";
import { getPageInfobox } from "@/server/queries/infobox";
import { getViewAs } from "@/server/queries/view-as";
import { getWorldContext } from "@/server/queries/worlds";
import { createSupabaseServerClient } from "@/server/supabase";

/** Lo que muestra la tarjeta de vista previa de una mención (NAV-02). */
export type PagePreview = {
  id: string;
  title: string;
  icon: string | null;
  crumbs: Crumb[];
  summary: string | null;
  knownByActive: boolean;
  /** Miniatura de la primera pestaña de imagen de la Infobox que se puede ver. */
  imageUrl: string | null;
  /** Las primeras propiedades con valor que se pueden ver. */
  properties: { label: string; value: string }[];
};

const MAX_PROPERTIES = 4;

/**
 * La tarjeta de vista previa de una página: todo sale de funciones de la base que filtran por
 * permisos ("Ver como…" incluido). Si no puede ver la página, null.
 */
export async function getPagePreview(
  worldSlug: string,
  pageId: string,
): Promise<PagePreview | null> {
  if (!z.uuid().safeParse(pageId).success) return null;
  const world = await getWorldContext(worldSlug);
  if (!world) return null;
  const viewAs = (await getViewAs(world))?.id ?? null;

  const supabase = await createSupabaseServerClient();
  const [{ data }, infobox] = await Promise.all([
    supabase.rpc("get_page_preview", {
      p_page_id: pageId,
      ...(viewAs ? { p_as_participation: viewAs } : {}),
    }),
    getPageInfobox(pageId, viewAs),
  ]);
  const page = data as Record<string, unknown> | null;
  if (!page || typeof page.title !== "string") return null;

  const imageId = infobox.images.find((image) => image.assetId)?.assetId ?? null;
  const images = imageId ? await getImageUrls([imageId]) : {};
  const properties = infobox.properties
    .filter((property) => property.value && property.type !== "image")
    .slice(0, MAX_PROPERTIES)
    .map((property) => ({ label: property.label, value: String(formatValue(property, {})) }));

  return {
    id: pageId,
    title: page.title,
    icon: typeof page.icon === "string" ? page.icon : null,
    crumbs: (Array.isArray(page.crumbs) ? page.crumbs : []) as Crumb[],
    summary: typeof page.summary === "string" && page.summary ? page.summary : null,
    knownByActive: page.known_by_active !== false,
    imageUrl: imageId ? (images[imageId]?.thumbUrl ?? null) : null,
    properties,
  };
}
