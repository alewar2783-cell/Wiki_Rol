import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, test } from "vitest";
import { FillView } from "./fill-dialog";

const pages = [
  { id: "p1", title: "Ciudad de Sal", missing: ["Clima", "Quién manda"] },
  { id: "p2", title: "Villa Cardo", missing: ["Clima"] },
  { id: "p3", title: "Puerto Gris", missing: [] },
];
const render = (existing: boolean, chosen: string[]) =>
  renderToStaticMarkup(
    <FillView
      templateName="Lugar"
      pages={pages}
      pending={false}
      error={null}
      existing={existing}
      chosen={new Set(chosen)}
      onExisting={() => {}}
      onChosen={() => {}}
      onClose={() => {}}
    />,
  );

describe("FillView", () => {
  test("de entrada, solo las tarjetas nuevas: no lista páginas", () => {
    const html = render(false, ["p1", "p2"]);
    expect(html).toContain("Solo en las tarjetas nuevas");
    expect(html).toContain("También en las que ya existen: 2");
    expect(html).not.toContain("Ciudad de Sal");
    expect(html).toContain("Guardar plantilla");
  });

  test("con las que ya existen, muestra qué gana cada una y cuántas están al día", () => {
    const html = render(true, ["p1"]);
    expect(html).toContain("+ Clima, + Quién manda");
    expect(html).toContain("Villa Cardo");
    expect(html).not.toContain("Puerto Gris");
    expect(html).toContain("1 más ya está al día.");
    expect(html).toContain("Guardar y agregar en 1");
    expect(html.match(/checked=""/g)).toHaveLength(2); // la opción y una casilla
  });

  test("sin ninguna elegida no deja guardar", () => {
    expect(render(true, [])).toMatch(/type="submit" disabled=""/);
  });
});
