import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { es } from "@/i18n/es";
import { GenerateDialogView } from "./generate-dialog";

vi.mock("@/server/actions/dungeons", () => ({ generateFloorContent: vi.fn() }));

const noop = () => {};

const render = (extra: Partial<Parameters<typeof GenerateDialogView>[0]> = {}) =>
  renderToStaticMarkup(
    <GenerateDialogView
      roomCount="8"
      seed="42"
      floorIsEmpty={false}
      pending={false}
      error={null}
      result={null}
      onRoomCount={noop}
      onSeed={noop}
      onRandom={noop}
      onSubmit={noop}
      onClose={noop}
      {...extra}
    />,
  );

describe("GenerateDialogView", () => {
  it("pide la cantidad de salas, de 3 a 30", () => {
    const html = render();
    expect(html).toContain("data-generate-dialog");
    const input = html.match(/<input[^>]*data-generate-rooms[^>]*>/)?.[0] ?? "";
    expect(input).toContain('type="number"');
    expect(input).toContain('min="3"');
    expect(input).toContain('max="30"');
    expect(input).toContain('value="8"');
  });

  it("«Al azar» queda fuera de la etiqueta: el campo se llama solo «Semilla»", () => {
    const html = render();
    const label =
      html
        .match(/<label[^>]*>[^<]*<\/label>/g)
        ?.find((one) => one.includes(es.dungeons.generate.seed)) ?? "";
    expect(label).not.toBe("");
    expect(label).not.toContain("data-generate-random");
    // la etiqueta apunta al campo por id
    const forId = label.match(/for="([^"]+)"/)?.[1];
    expect(forId).toBeTruthy();
    expect(html).toContain(`id="${forId}"`);
    expect(html).toContain("data-generate-random");
  });

  it("no deja cerrar mientras trabaja", () => {
    const html = render({ pending: true });
    expect(html).toMatch(/<button[^>]*aria-label="Cerrar"[^>]*disabled/);
  });

  it("pide la semilla y ofrece «Al azar»", () => {
    const html = render({ seed: "1234" });
    const input = html.match(/<input[^>]*data-generate-seed[^>]*>/)?.[0] ?? "";
    expect(input).toContain('type="number"');
    expect(input).toContain('min="0"');
    expect(input).toContain('max="2147483647"');
    expect(input).toContain('value="1234"');
    expect(html).toMatch(/<button[^>]*data-generate-random[^>]*>/);
    expect(html).toContain(es.dungeons.generate.random);
    expect(html).toMatch(/<button[^>]*data-generate-submit[^>]*>/);
  });

  it("avisa que reemplaza el contenido del piso si el piso tiene algo", () => {
    expect(render({ floorIsEmpty: false })).toContain(es.dungeons.generate.replaceWarning);
  });

  it("si el piso está vacío, no muestra el aviso", () => {
    expect(render({ floorIsEmpty: true })).not.toContain(es.dungeons.generate.replaceWarning);
  });

  it("tras generar dice cuántas salas se colocaron y recuerda la semilla", () => {
    const html = render({ result: { placed: 6, requested: 6, seed: 42 } });
    expect(html).toContain("data-generate-result");
    expect(html).toContain("Se colocaron 6 salas (más los pasillos que las unen).");
    expect(html).toContain(es.dungeons.generate.seedUsed(42));
  });

  it("si entraron menos salas de las pedidas, lo dice", () => {
    const html = render({ result: { placed: 2, requested: 30, seed: 7 } });
    expect(html).toContain("Se colocaron 2 de 30 salas (más los pasillos que las unen).");
  });

  it("si no entró ninguna, también lo dice", () => {
    const html = render({ result: { placed: 0, requested: 10, seed: 7 } });
    expect(html).toContain(es.dungeons.generate.placedNone);
  });

  it("sin resultado no muestra la línea de resultado y muestra el error si hay", () => {
    expect(render()).not.toContain("data-generate-result");
    expect(render({ error: "No se pudo" })).toContain("No se pudo");
  });

  it("no deja generar mientras trabaja", () => {
    const html = render({ pending: true });
    expect(html.match(/<button[^>]*data-generate-submit[^>]*>/)?.[0]).toContain("disabled");
  });
});
