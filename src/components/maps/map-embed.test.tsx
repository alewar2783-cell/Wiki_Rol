import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { es } from "@/i18n/es";
import type { MapData } from "@/lib/maps/types";
import { MapEmbedView } from "./map-embed";

// Las acciones del servidor traen `server-only`; aquí solo se prueba la vista pura.
vi.mock("@/server/actions/maps", () => ({ loadMapEmbed: async () => null }));
vi.mock("@/server/actions/map-fog", () => ({ fetchFog: async () => null }));

const MAP_ID = "11111111-1111-4111-8111-111111111111";

const data: MapData = {
  id: MAP_ID,
  worldId: "99999999-9999-4999-8999-999999999999",
  name: "Costa de Eldoria",
  width: 800,
  height: 600,
  baseAssetId: "22222222-2222-4222-8222-222222222222",
  page: null,
  expansionId: null,
  layers: [],
  pins: [],
};

describe("MapEmbedView", () => {
  it("cargando: avisa y no dibuja el visor", () => {
    const html = renderToStaticMarkup(
      <MapEmbedView state={{ status: "loading" }} worldSlug="eldoria" mapId={MAP_ID} />,
    );
    expect(html).toContain(es.mentions.previewLoading);
    expect(html).not.toContain(es.maps.openMap);
  });

  it("no disponible: muestra el texto y ningún visor ni botón", () => {
    const html = renderToStaticMarkup(
      <MapEmbedView state={{ status: "unavailable" }} worldSlug="eldoria" mapId={MAP_ID} />,
    );
    expect(html).toContain(es.maps.unavailable);
    // el visor (con o sin su marcador de carga) y el botón no están
    expect(html).not.toContain("aria-busy");
    expect(html).not.toContain("isolate");
    expect(html).not.toContain(es.maps.openMap);
    expect(html).not.toContain("<a ");
  });

  it("no disponible: no revela nada del mapa (ni el nombre ni el id)", () => {
    const html = renderToStaticMarkup(
      <MapEmbedView state={{ status: "unavailable" }} worldSlug="eldoria" mapId={MAP_ID} />,
    );
    expect(html).not.toContain("Costa de Eldoria");
    expect(html).not.toContain(MAP_ID);
  });

  it("listo: muestra el botón «Abrir mapa» que va a la pantalla del mapa", () => {
    const html = renderToStaticMarkup(
      <MapEmbedView state={{ status: "ready", data }} worldSlug="eldoria" mapId={MAP_ID} />,
    );
    expect(html).toContain(es.maps.openMap);
    expect(html).toContain(`href="/w/eldoria/mapas/${MAP_ID}"`);
    expect(html).not.toContain(es.maps.unavailable);
  });

  it("listo: el visor mide 360px por defecto y acepta otro alto", () => {
    const base = renderToStaticMarkup(
      <MapEmbedView state={{ status: "ready", data }} worldSlug="eldoria" mapId={MAP_ID} />,
    );
    expect(base).toContain("height:360px");
    const tall = renderToStaticMarkup(
      <MapEmbedView
        state={{ status: "ready", data }}
        worldSlug="eldoria"
        mapId={MAP_ID}
        height="500px"
      />,
    );
    expect(tall).toContain("height:500px");
  });
});
