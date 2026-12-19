import { describe, expect, it } from "vitest";
import { pickDropTarget, type RowBox } from "./drop-target";

// Tres bloques de 26 px con 4 px de hueco entre ellos (como el lienzo real).
const row = (id: string, top: number): RowBox => ({
  id,
  top,
  bottom: top + 26,
  left: 100,
  right: 700,
});
const rows = [row("a", 0), row("b", 30), row("c", 60)];

describe("pickDropTarget", () => {
  it("la mitad de arriba de una fila es «antes»; la de abajo, «después»", () => {
    expect(pickDropTarget(rows, [], 300, 35)).toEqual({ id: "b", side: "before" });
    expect(pickDropTarget(rows, [], 300, 52)).toEqual({ id: "b", side: "after" });
  });

  it("soltar en el hueco entre dos bloques también cuenta (antes se perdía)", () => {
    expect(pickDropTarget(rows, [], 300, 28)).toEqual({ id: "a", side: "after" });
    expect(pickDropTarget(rows, [], 300, 59)).toEqual({ id: "c", side: "before" });
  });

  it("los márgenes de los lados también valen", () => {
    expect(pickDropTarget(rows, [], 60, 40)).toEqual({ id: "b", side: "before" });
    expect(pickDropTarget(rows, [], 740, 80)).toEqual({ id: "c", side: "after" });
  });

  it("encima del primero o debajo del último, cerca: se acomoda en la punta", () => {
    expect(pickDropTarget(rows, [], 300, -20)).toEqual({ id: "a", side: "before" });
    expect(pickDropTarget(rows, [], 300, 120)).toEqual({ id: "c", side: "after" });
  });

  it("muy lejos del lienzo no hay destino (soltar ahí cancela)", () => {
    expect(pickDropTarget(rows, [], 300, 400)).toBeNull();
    expect(pickDropTarget(rows, [], 900, 400)).toBeNull();
  });

  it("entre filas anidadas gana la más interna", () => {
    const panel: RowBox = { id: "p", top: 100, bottom: 200, left: 100, right: 700 };
    const inner: RowBox = { id: "i", top: 120, bottom: 146, left: 120, right: 680 };
    expect(pickDropTarget([panel, inner], [], 300, 125)).toEqual({ id: "i", side: "before" });
    // en el borde del panel (fuera del hijo) es el panel
    expect(pickDropTarget([panel, inner], [], 300, 105)).toEqual({ id: "p", side: "before" });
  });

  it("un hueco vacío de contenedor recibe el bloque por dentro", () => {
    const panel: RowBox = { id: "p", top: 100, bottom: 200, left: 100, right: 700 };
    const slot: RowBox = { id: "p", top: 140, bottom: 170, left: 110, right: 690 };
    expect(pickDropTarget([panel], [slot], 300, 150)).toEqual({ id: "p", side: "inside" });
  });
});
