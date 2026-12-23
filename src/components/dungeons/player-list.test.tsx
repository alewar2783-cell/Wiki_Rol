import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { esDungeons } from "@/i18n/dungeons";
import { PlayerList } from "./player-list";

const render = (dungeons: { id: string; name: string }[]) =>
  renderToStaticMarkup(<PlayerList worldSlug="mundo" dungeons={dungeons} />);

describe("PlayerList", () => {
  it("una tarjeta con enlace por cada mazmorra visible", () => {
    const html = render([
      { id: "d1", name: "Cripta" },
      { id: "d2", name: "Torre" },
    ]);
    expect(html).toContain('href="/w/mundo/mazmorras/d1"');
    expect(html).toContain('href="/w/mundo/mazmorras/d2"');
    expect(html).toContain("Cripta");
    expect(html).toContain("Torre");
  });

  it("los nombres se escapan: nunca se interpretan como HTML", () => {
    const html = render([{ id: "d1", name: "<img src=x onerror=1>" }]);
    expect(html).not.toContain("<img");
    expect(html).toContain("&lt;img");
  });

  it("sin mazmorras muestra un estado vacío amistoso y ningún enlace", () => {
    const html = render([]);
    expect(html).toContain(esDungeons.player.listEmpty);
    expect(html).not.toContain("<a ");
  });
});
