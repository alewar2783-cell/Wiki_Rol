import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, test, vi } from "vitest";
import { es } from "@/i18n/es";
import type { Infobox, InfoboxProperty } from "@/server/queries/infobox";
import { InfoboxView } from "./infobox-view";

vi.mock("server-only", () => ({}));
vi.mock("next/navigation", () => ({ usePathname: () => "/w/eldoria/p/capitana-vesna-00000115" }));

const ID = "e1d00000-0000-4000-8000-000000000f91";

const audioProperty = (value: Record<string, unknown> | null): InfoboxProperty => ({
  id: "p1",
  key: "voz",
  label: "Voz",
  type: "audio",
  options: [],
  relation: { collectionId: null, multiple: false },
  calendar: null,
  section: null,
  position: "a0",
  collection: false,
  value,
  knownByActive: true,
  visibility: null,
  visibleTo: [],
  columnVisibility: null,
});

const view = (value: Record<string, unknown> | null) => {
  const infobox: Infobox = { images: [], properties: [audioProperty(value)] };
  return renderToStaticMarkup(
    <InfoboxView title="Vesna" infobox={infobox} images={{}} worldSlug="eldoria" />,
  );
};

describe("InfoboxView con una propiedad de audio", () => {
  test("con audio muestra la etiqueta y un botón Reproducir compacto (sin repetir el título)", () => {
    const html = view({ asset_id: ID });
    expect(html).toContain("Voz");
    expect(html).toContain(`aria-label="${es.audio.play}"`);
    expect(html).not.toContain(es.audio.untitled);
  });

  test("sin audio dice que no tiene valor", () => {
    const html = view(null);
    expect(html).toContain(es.infobox.noValue);
    expect(html).not.toContain(`aria-label="${es.audio.play}"`);
  });

  test("un valor sin asset tampoco dibuja el reproductor", () => {
    expect(view({ asset_id: null })).not.toContain(`aria-label="${es.audio.play}"`);
  });
});
