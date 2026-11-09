import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { es } from "@/i18n/es";
import type { MapSummary } from "@/lib/maps/types";
import { MapCard } from "./map-card";

const map = (extra: Partial<MapSummary> = {}): MapSummary => ({
  id: "11111111-1111-4111-8111-111111111111",
  name: "Costa de Eldoria",
  baseAssetId: "22222222-2222-4222-8222-222222222222",
  expansionName: null,
  ...extra,
});

const render = (summary: MapSummary) =>
  renderToStaticMarkup(
    <MapCard
      map={summary}
      href={`/w/eldoria/mapas/${summary.id}`}
      thumbHref={`/w/eldoria/mapa/${summary.baseAssetId}?t=thumb`}
    />,
  );

describe("MapCard", () => {
  it("dibuja el nombre del mapa", () => {
    expect(render(map())).toContain("Costa de Eldoria");
  });

  it("es un enlace a la pantalla del mapa", () => {
    const html = render(map());
    expect(html).toContain("<a ");
    expect(html).toContain('href="/w/eldoria/mapas/11111111-1111-4111-8111-111111111111"');
  });

  it("muestra la miniatura de la ruta estable, con el nombre como texto alternativo", () => {
    const html = render(map());
    expect(html).toContain('src="/w/eldoria/mapa/22222222-2222-4222-8222-222222222222?t=thumb"');
    expect(html).toContain('alt="Costa de Eldoria"');
    expect(html).toContain('loading="lazy"');
  });

  it("muestra la insignia de la expansión cuando el mapa es de una", () => {
    const html = render(map({ expansionName: "Sombras del norte" }));
    expect(html).toContain(es.maps.expansion("Sombras del norte"));
  });

  it("no muestra insignia si el mapa no es de ninguna expansión", () => {
    expect(render(map())).not.toContain("Expansión");
  });

  it("escapa el nombre", () => {
    const html = render(map({ name: "<script>x</script>" }));
    expect(html).not.toContain("<script>");
    expect(html).toContain("&lt;script&gt;");
  });
});
