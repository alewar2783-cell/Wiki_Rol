import "server-only";
import type { PropertyType, SelectOption } from "@/lib/infobox/schema";
import type { Visibility } from "@/server/queries/pages";
import { createSupabaseServerClient } from "@/server/supabase";

export type InfoboxImage = {
  id: string;
  label: string;
  assetId: string | null;
  caption: string | null;
  position: string;
  knownByActive: boolean;
  /** Solo llegan al GM. */
  visibility: Visibility | null;
  visibleTo: string[];
};

export type InfoboxProperty = {
  id: string;
  key: string;
  label: string;
  type: PropertyType;
  options: SelectOption[];
  section: string | null;
  position: string;
  /** null si no tiene valor o si el valor está oculto para este usuario. */
  value: Record<string, unknown> | null;
  knownByActive: boolean;
  visibility: Visibility | null;
  visibleTo: string[];
};

export type Infobox = { images: InfoboxImage[]; properties: InfoboxProperty[] };

type Raw = Record<string, unknown>;
const text = (value: unknown) => (typeof value === "string" ? value : null);
const ids = (value: unknown) =>
  Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : [];

/** La Infobox de una página, con solo lo que el usuario puede ver (get_page_infobox). */
/** `viewAs`: id de una participación para que el GM vea como ese personaje (ROLE-08). */
export async function getPageInfobox(pageId: string, viewAs?: string | null): Promise<Infobox> {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.rpc("get_page_infobox", {
    p_page_id: pageId,
    ...(viewAs ? { p_as_participation: viewAs } : {}),
  });
  const box = (data ?? {}) as { images?: Raw[]; properties?: Raw[] };

  return {
    images: (box.images ?? []).map((row) => ({
      id: String(row.id),
      label: String(row.label),
      assetId: text(row.asset_id),
      caption: text(row.caption),
      position: String(row.position),
      knownByActive: row.known_by_active !== false,
      visibility: text(row.visibility) as Visibility | null,
      visibleTo: ids(row.visible_to),
    })),
    properties: (box.properties ?? []).map((row) => {
      const config = (row.config ?? {}) as { options?: SelectOption[] };
      return {
        id: String(row.id),
        key: String(row.key),
        label: String(row.label),
        type: row.type as PropertyType,
        options: Array.isArray(config.options) ? config.options : [],
        section: text(row.section),
        position: String(row.position),
        value:
          row.value && typeof row.value === "object"
            ? (row.value as Record<string, unknown>)
            : null,
        knownByActive: row.known_by_active !== false,
        visibility: text(row.visibility) as Visibility | null,
        visibleTo: ids(row.visible_to),
      };
    }),
  };
}

/** Las imágenes que usa una Infobox (pestañas y propiedades de tipo imagen). */
export function infoboxAssetIds(box: Infobox): string[] {
  return [
    ...box.images.flatMap((image) => (image.assetId ? [image.assetId] : [])),
    ...box.properties.flatMap((property) =>
      property.type === "image" && typeof property.value?.asset_id === "string"
        ? [property.value.asset_id]
        : [],
    ),
  ];
}
