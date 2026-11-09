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

const render = (summary: MapSummary, visibility?: "gm" | "all" | "custom") =>
  renderToStaticMarkup(
    <MapCard
      map={summary}
      visibility={visibility}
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

  it("muestra la miniatura de la ruta estable (decorativa)", () => {
    const html = render(map());
    expect(html).toContain('src="/w/eldoria/mapa/22222222-2222-4222-8222-222222222222?t=thumb"');
    // El nombre ya está en el texto del enlace: la imagen es decorativa
    expect(html).toContain('alt=""');
    expect(html).toContain('loading="lazy"');
  });

  it("muestra la insignia de la expansión cuando el mapa es de una", () => {
    const html = render(map({ expansionName: "Sombras del norte" }));
    expect(html).toContain(es.maps.expansion("Sombras del norte"));
  });

  it("no muestra insignia si el mapa no es de ninguna expansión", () => {
    expect(render(map())).not.toContain("Expansión");
  });

  describe("insignia de visibilidad (solo la ve el GM)", () => {
    it("sin la prop (jugadores) no dibuja ninguna insignia", () => {
      const html = render(map());
      expect(html).not.toContain(es.maps.visibilityBadge.gm);
      expect(html).not.toContain(es.maps.visibilityBadge.all);
      expect(html).not.toContain(es.maps.visibilityBadge.custom);
    });

    it.each(["gm", "all", "custom"] as const)("con «%s» dibuja su texto", (visibility) => {
      const html = render(map(), visibility);
      expect(html).toContain(es.maps.visibilityBadge[visibility]);
      for (const other of (["gm", "all", "custom"] as const).filter((key) => key !== visibility)) {
        expect(html).not.toContain(es.maps.visibilityBadge[other]);
      }
    });
  });

  it("escapa el nombre", () => {
    const html = render(map({ name: "<script>x</script>" }));
    expect(html).not.toContain("<script>");
    expect(html).toContain("&lt;script&gt;");
  });
});
