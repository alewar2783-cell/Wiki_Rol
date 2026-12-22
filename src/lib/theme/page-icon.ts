import { type GalleryIcon, isGalleryIcon } from "./page-icon-gallery";
import { ICON_SPRITE } from "./page-icon-sprite";

// El ícono de una página (F7): uno de la galería, una imagen subida al mundo o un emoji (texto corto). Se guarda en la misma
// columna `pages.icon` como texto: `icon:<clave>`, `asset:<uuid>` o el emoji tal cual. La base comprueba el largo y la forma
// de la imagen (pages_icon_check); una clave de la galería entra en sus 16 letras.

export type PageIcon =
  | { kind: "none" }
  | { kind: "emoji"; text: string }
  | { kind: "image"; assetId: string }
  | { kind: "gallery"; key: GalleryIcon };

/** Igual que la regla de la base: minúsculas (los uuid de Postgres salen así). */
const ASSET_ICON = /^asset:([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/;
/** Largo máximo de un emoji, contado en letras (puntos de código) como lo cuenta la base. */
export const EMOJI_MAX = 16;

export const assetIcon = (assetId: string): string => `asset:${assetId}`;

export const galleryIcon = (key: GalleryIcon): string => `icon:${key}`;

/** La dirección del dibujo de un ícono de la galería, para `<use href>`. */
export const galleryIconHref = (key: GalleryIcon): string => `${ICON_SPRITE}#${key}`;

export function parsePageIcon(icon: string | null | undefined): PageIcon {
  const text = icon?.trim();
  if (!text) return { kind: "none" };
  const asset = ASSET_ICON.exec(text);
  if (asset?.[1]) return { kind: "image", assetId: asset[1] };
  // Una clave que esta versión no conoce no es un ícono: se ve el de siempre, nunca «icon:algo»
  if (text.startsWith("icon:")) {
    const key = text.slice(5);
    return isGalleryIcon(key) ? { kind: "gallery", key } : { kind: "none" };
  }
  // «asset:» mal escrito o un texto largo no son un ícono: nunca se muestran como texto suelto
  if (text.startsWith("asset:") || [...text].length > EMOJI_MAX) return { kind: "none" };
  return { kind: "emoji", text };
}

/** El ícono delante de un nombre donde solo entra texto (una `<option>`): el emoji o nada. */
export function iconPrefix(icon: string | null | undefined): string {
  const parsed = parsePageIcon(icon);
  return parsed.kind === "emoji" ? `${parsed.text} ` : "";
}

export const hasPageIcon = (icon: string | null | undefined): boolean =>
  parsePageIcon(icon).kind !== "none";
