"use server";

import { Suspense, type ReactNode } from "react";
import { es } from "@/i18n/es";
import { PANEL_REQUEST } from "@/lib/panels/request";
import { canSitBeside, parsePanelHref } from "@/lib/panels/routes";
import { panelElement } from "@/server/panels";

/**
 * Dibuja una pantalla del mundo para un panel lateral. Es la misma pantalla de su dirección, con las mismas comprobaciones:
 * acá no se decide ningún permiso. null: esa dirección no va en un panel.
 * Por `request` el proxy reconoce el pedido y lo pasa a la dirección del panel (lib/panels/request.ts).
 */
export async function loadPanel(
  request: typeof PANEL_REQUEST,
  worldSlug: string,
  href: string,
): Promise<ReactNode> {
  if (request !== PANEL_REQUEST) return null;
  if (typeof worldSlug !== "string" || typeof href !== "string") return null;
  const route = parsePanelHref(worldSlug, href);
  if (!route || !canSitBeside(route)) return null;
  return (
    <Suspense fallback={<p className="text-wiki-muted">{es.panel.loading}</p>}>
      {panelElement(worldSlug, route)}
    </Suspense>
  );
}
