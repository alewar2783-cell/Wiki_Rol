import "server-only";
import type { Calendar } from "@/engines/calendar";
import type { PropertyConfig, PropertyType, SelectOption } from "@/lib/infobox/schema";
import { getCalendars } from "@/server/queries/calendars";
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
  /** Relación: colección destino y si admite varias páginas. */
  relation: { collectionId: string | null; multiple: boolean };
  /** Fecha: su calendario; null si no es una fecha o si fue borrado. */
  calendar: Calendar | null;
  /** Fecha: no se pudieron leer los calendarios (no es lo mismo que borrado). */
  calendarError?: boolean;
  section: string | null;
  position: string;
  /** Columna de la colección de la página (compartida por todas sus entradas, F4). */
  collection: boolean;
  /** null si no tiene valor o si el valor está oculto para este usuario. */
  value: Record<string, unknown> | null;
  knownByActive: boolean;
  /** Solo llegan al GM. En una columna de colección, son los de la CELDA de esta página. */
  visibility: Visibility | null;
  visibleTo: string[];
  /** Solo para el GM y en columnas: quién ve la columna entera. */
  columnVisibility: Visibility | null;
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
  const calendars = (box.properties ?? []).some((row) => row.type === "date")
    ? await getPageCalendars(pageId, viewAs)
    : [];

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
      return {
        id: String(row.id),
        key: String(row.key),
        label: String(row.label),
        type: row.type as PropertyType,
        ...readConfig(row.config),
        ...readCalendar(row.type, row.config, calendars),
        collection: row.collection === true,
        section: text(row.section),
        position: String(row.position),
        value:
          row.value && typeof row.value === "object"
            ? (row.value as Record<string, unknown>)
            : null,
        knownByActive: row.known_by_active !== false,
        visibility: text(row.visibility) as Visibility | null,
        visibleTo: ids(row.visible_to),
        columnVisibility: text(row.column_visibility) as Visibility | null,
      };
    }),
  };
}

/** Los calendarios del mundo de esta página; null si no se pudieron leer. */
async function getPageCalendars(pageId: string, viewAs?: string | null) {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.from("pages").select("world_id").eq("id", pageId).maybeSingle();
  return data ? getCalendars(data.world_id, viewAs) : null;
}

function readCalendar(
  type: unknown,
  config: unknown,
  calendars: Calendar[] | null,
): Pick<InfoboxProperty, "calendar" | "calendarError"> {
  if (type !== "date") return { calendar: null };
  if (!calendars) return { calendar: null, calendarError: true };
  const id = ((config ?? {}) as PropertyConfig).calendar_id;
  return { calendar: calendars.find((one) => one.id === id) ?? null };
}

/** Las opciones (select y etiquetas) y la configuración de una relación. */
export function readConfig(raw: unknown): Pick<InfoboxProperty, "options" | "relation"> {
  const config = (raw ?? {}) as PropertyConfig;
  return {
    options: Array.isArray(config.options) ? config.options : [],
    relation: {
      collectionId: typeof config.collection_id === "string" ? config.collection_id : null,
      multiple: config.multiple !== false,
    },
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
