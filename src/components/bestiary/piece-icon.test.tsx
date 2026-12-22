import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { factoryLibrary, keyed } from "@/lib/bestiary/test-library";
import type { Piece } from "@/lib/bestiary/types";
import { Cover, iconOf, PIECE_ICON_NAMES } from "./piece-icon";

const lib = factoryLibrary();

describe("los dibujos de las piezas", () => {
  it("cada ícono de la base de fábrica existe", () => {
    const names = (Object.values(lib).flat() as Piece[]).flatMap((one) => iconOf(one) ?? []);
    expect(names.length).toBeGreaterThan(40);
    expect(names.filter((name) => !PIECE_ICON_NAMES.includes(name))).toEqual([]);
  });

  it("la tapa con imagen pide siempre la miniatura, y recién al verse", () => {
    const wolf = keyed(lib, "species", "lobo");
    const html = renderToStaticMarkup(
      <Cover lib={lib} worldSlug="demo" species={{ ...wolf, image: "abc" }} />,
    );
    expect(html).toContain('src="/w/demo/imagen/abc?t=thumb"');
    expect(html).toContain('loading="lazy"');
    expect(renderToStaticMarkup(<Cover lib={lib} worldSlug="demo" species={wolf} />)).toContain(
      "<svg",
    );
  });
});
