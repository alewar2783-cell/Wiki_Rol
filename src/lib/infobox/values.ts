import { type Calendar, formatDate } from "@/engines/calendar";
import { es } from "@/i18n/es";
import { HIDDEN_LABEL } from "@/lib/blocks/rich-text";
import type { PropertyType, SelectOption } from "./schema";

// Leer el valor de una propiedad o de una celda tal como llega de la base (ya filtrado).

/** Una página de una relación: con su título, o oculta para quien lee (???, sin id). */
export type RelatedPage = { id: string; title: string; icon: string | null } | { hidden: true };

/** Las páginas de una relación ({"pages": [...]}, como la devuelve la base). */
export function relatedPages(value: Record<string, unknown> | null | undefined): RelatedPage[] {
  const pages = value?.pages;
  if (!Array.isArray(pages)) return [];
  return pages.flatMap((page): RelatedPage[] => {
    if (!page || typeof page !== "object") return [];
    const item = page as Record<string, unknown>;
    if (typeof item.id === "string" && typeof item.title === "string") {
      return [
        { id: item.id, title: item.title, icon: typeof item.icon === "string" ? item.icon : null },
      ];
    }
    return [{ hidden: true }];
  });
}

/** Los ids de las páginas visibles de una relación (lo que el editor vuelve a guardar). */
export function relatedPageIds(value: Record<string, unknown> | null | undefined): string[] {
  return relatedPages(value).flatMap((page) => ("id" in page ? [page.id] : []));
}

/** Los ids de las opciones elegidas en unas etiquetas. */
export function optionIds(value: Record<string, unknown> | null | undefined): string[] {
  const ids = value?.option_ids;
  return Array.isArray(ids) ? ids.filter((id): id is string => typeof id === "string") : [];
}

/**
 * El valor como texto plano (vista previa, ordenar, filtrar). null si está vacío.
 * `yesNo`: cómo se escribe una casilla marcada o sin marcar.
 * `calendar`: el de una fecha; null si fue borrado, sin pasar si no se pudo leer.
 */
export function valueText(
  type: PropertyType,
  options: readonly SelectOption[],
  value: Record<string, unknown> | null | undefined,
  yesNo: readonly [string, string] = ["Sí", "No"],
  calendar?: Calendar | null,
): string | null {
  if (!value) return null;
  switch (type) {
    case "text":
      return typeof value.text === "string" && value.text ? value.text : null;
    case "number":
      return typeof value.number === "number" ? value.number.toLocaleString("es") : null;
    case "checkbox":
      return value.checked === true ? yesNo[0] : yesNo[1];
    case "select":
      return options.find((option) => option.id === value.option_id)?.label ?? null;
    case "multi_select": {
      const ids = optionIds(value);
      const labels = options.filter((option) => ids.includes(option.id)).map((o) => o.label);
      return labels.length ? labels.join(", ") : null;
    }
    case "relation": {
      const pages = relatedPages(value);
      return pages.length
        ? pages.map((page) => ("title" in page ? page.title : HIDDEN_LABEL)).join(", ")
        : null;
    }
    case "date": {
      const { day, precision } = value;
      if (typeof day !== "number") return null;
      if (calendar === undefined) return es.calendar.date.unavailable;
      if (calendar === null) return es.calendar.date.deleted;
      return formatDate(
        calendar,
        day,
        precision === "year" || precision === "month" ? precision : "day",
      );
    }
    case "image":
    case "audio":
      return null;
  }
}
