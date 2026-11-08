// El ícono de una página (F7): un emoji (texto corto) o una imagen subida al mundo. Se guarda en la misma columna
// `pages.icon` como texto: el emoji tal cual, la imagen como `asset:<uuid>`. La base lo comprueba (pages_icon_check).

export type PageIcon =
  { kind: "none" } | { kind: "emoji"; text: string } | { kind: "image"; assetId: string };

/** Igual que la regla de la base: minúsculas (los uuid de Postgres salen así). */
const ASSET_ICON = /^asset:([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/;
/** Largo máximo de un emoji, contado en letras (puntos de código) como lo cuenta la base. */
export const EMOJI_MAX = 16;

export const assetIcon = (assetId: string): string => `asset:${assetId}`;

export function parsePageIcon(icon: string | null | undefined): PageIcon {
  const text = icon?.trim();
  if (!text) return { kind: "none" };
  const asset = ASSET_ICON.exec(text);
  if (asset?.[1]) return { kind: "image", assetId: asset[1] };
  // «asset:» mal escrito o un texto largo no son un ícono: nunca se muestran como texto suelto
  if (text.startsWith("asset:") || [...text].length > EMOJI_MAX) return { kind: "none" };
  return { kind: "emoji", text };
}

export const hasPageIcon = (icon: string | null | undefined): boolean =>
  parsePageIcon(icon).kind !== "none";
