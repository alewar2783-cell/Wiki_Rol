import { canSitBeside, parsePanelHref } from "@/lib/panels/routes";

// Cómo reconoce el proxy el pedido de un panel lateral. Una acción de servidor es un POST a la dirección que está abierta, y
// la app compilada dibuja su resultado solo con los componentes de cliente de ESA ruta: un mapa pedido desde las misiones
// fallaba. El proxy lo pasa a la dirección del panel, que ya tiene los suyos y no le agrega peso a ninguna otra pantalla.

/** Primer dato de la acción `loadPanel`: distingue su pedido del de cualquier otra acción sin mirar nada interno de Next. */
export const PANEL_REQUEST = "panel-lateral";

/** El pedido son dos direcciones cortas; lo que pesa más (una imagen, un texto) no se lee. */
export const PANEL_REQUEST_MAX_BYTES = 8_192;

/** La dirección a la que va el pedido de un panel, o null si el pedido no es de un panel de ese mismo mundo. */
export function panelRequestPath(pathname: string, body: string): string | null {
  const worldSlug = /^\/w\/([^/]+)(?:\/|$)/.exec(pathname)?.[1];
  if (!worldSlug || !body.startsWith(`["${PANEL_REQUEST}"`)) return null;
  let args: unknown;
  try {
    args = JSON.parse(body);
  } catch {
    return null;
  }
  if (!Array.isArray(args)) return null;
  const [, slug, href] = args as unknown[];
  if (slug !== worldSlug || typeof href !== "string") return null;
  const route = parsePanelHref(worldSlug, href);
  return route && canSitBeside(route) ? route.href.replace(/[?#].*$/, "") : null;
}
