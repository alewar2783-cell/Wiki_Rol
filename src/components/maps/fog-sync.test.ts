import { describe, expect, it } from "vitest";
import { applyCircle, createMask, isRevealedAt, packMask, unpackMask } from "@/lib/fog/mask";
import { didSave, initialSync, receive, SEEN_KEPT, settle, type SyncState } from "./fog-sync";

// Grilla de 40 × 20 celdas de 10 px
const GRID = { cols: 40, rows: 20, cell: 10 };
const packWith = (...circles: [number, number][]): string => {
  const mask = createMask(GRID, false);
  for (const [x, y] of circles) applyCircle(mask, x, y, 25, true);
  return packMask(mask);
};
const S0 = packWith();
const A = packWith([100, 100]);
const AB = packWith([100, 100], [300, 100]);
const FOREIGN = packWith([200, 150]);

/** Un editor mínimo con el mismo contrato que `useFogEditor`: la máscara de trabajo + el estado de sincronía. */
function editor(first: string) {
  let sync: SyncState = initialSync();
  let working = unpackMask(GRID, first)!;
  let dirty = false;
  let live = false;
  const adoptPacked = (packed: string | null) => {
    if (packed !== null) working = unpackMask(GRID, packed)!;
  };
  const first_ = receive(sync, first, false);
  sync = first_.state;
  return {
    get working() {
      return working;
    },
    stroke(x: number, y: number) {
      applyCircle(working, x, y, 25, true);
      dirty = true;
    },
    /** El guardado terminó bien. */
    saved() {
      const packed = packMask(working);
      sync = didSave(sync, packed);
      dirty = false;
      return packed;
    },
    /** Llega una lectura del servidor (aviso, refetch, router.refresh…). */
    server(packed: string) {
      const out = receive(sync, packed, dirty || live);
      sync = out.state;
      adoptPacked(out.adopt);
      return out.adopt !== null;
    },
    /** Un gesto que no cambió nada. */
    noopGesture() {
      const out = settle(sync);
      sync = out.state;
      adoptPacked(out.adopt);
      return out.adopt !== null;
    },
    setLive(value: boolean) {
      live = value;
    },
  };
}

const revealed = (mask: ReturnType<typeof editor>["working"], x: number, y: number) =>
  isRevealedAt(mask, x, y);

describe("fog-sync: el editor no revierte sus propios trazos", () => {
  it("(i) trazo → guardado → sin que haya llegado el eco: no vuelve a la lectura vieja", () => {
    const e = editor(S0);
    e.stroke(100, 100);
    e.saved();
    // La lectura original (S0) se vuelve a evaluar en cualquier momento: no es nueva
    expect(e.server(S0)).toBe(false);
    expect(e.noopGesture()).toBe(false);
    expect(revealed(e.working, 100, 100)).toBe(true);
  });

  it("(ii) el eco del guardado llega después: se ignora", () => {
    const e = editor(S0);
    e.stroke(100, 100);
    const x = e.saved();
    expect(e.server(x)).toBe(false);
    expect(revealed(e.working, 100, 100)).toBe(true);
  });

  it("(iii) un segundo trazo se pinta encima del primero y lo guardado trae los dos", () => {
    const e = editor(S0);
    e.stroke(100, 100);
    e.saved();
    e.server(S0); // lectura vieja intermedia
    e.stroke(300, 100);
    const second = e.saved();
    expect(second).toBe(AB);
    const mask = unpackMask(GRID, second)!;
    expect(isRevealedAt(mask, 100, 100)).toBe(true);
    expect(isRevealedAt(mask, 300, 100)).toBe(true);
  });

  it("(iv) un clic que no cambia nada justo después de guardar no revierte", () => {
    const e = editor(S0);
    e.stroke(100, 100);
    e.saved();
    expect(e.noopGesture()).toBe(false);
    expect(revealed(e.working, 100, 100)).toBe(true);
  });

  it("(v) una máscara de otro lado, realmente nueva, sí se adopta cuando no hay nada pendiente", () => {
    const e = editor(S0);
    expect(e.server(FOREIGN)).toBe(true);
    expect(revealed(e.working, 200, 150)).toBe(true);
    // …y su eco o relectura no se vuelve a aplicar
    expect(e.server(FOREIGN)).toBe(false);
  });

  it("(vi) una lectura que llega con cambios sin guardar se aplaza, no se pierde ni pisa", () => {
    const e = editor(S0);
    e.stroke(100, 100);
    expect(e.server(FOREIGN)).toBe(false);
    expect(revealed(e.working, 100, 100)).toBe(true);
    expect(revealed(e.working, 200, 150)).toBe(false);
  });

  it("(vi) aplazada durante un gesto que no cambia nada: se evalúa al terminar y se adopta", () => {
    const e = editor(S0);
    e.setLive(true);
    expect(e.server(FOREIGN)).toBe(false);
    e.setLive(false);
    expect(e.noopGesture()).toBe(true);
    expect(revealed(e.working, 200, 150)).toBe(true);
  });

  it("(vi) aplazada mientras había cambios: tras guardar, el guardado propio manda (última escritura gana)", () => {
    const e = editor(S0);
    e.stroke(100, 100);
    e.server(FOREIGN);
    e.saved();
    expect(e.noopGesture()).toBe(false);
    expect(revealed(e.working, 100, 100)).toBe(true);
    expect(revealed(e.working, 200, 150)).toBe(false);
  });

  it("una lectura aplazada que ya se había visto (eco viejo) no se adopta al terminar el gesto", () => {
    const e = editor(S0);
    e.stroke(100, 100);
    const x = e.saved();
    e.stroke(300, 100);
    e.saved(); // el segundo guardado deja X como una máscara ya vista, no como la conocida
    // Llega el eco atrasado de X mientras hay un gesto en curso: se aplaza…
    e.setLive(true);
    expect(e.server(x)).toBe(false);
    e.setLive(false);
    // …y al terminar el gesto (sin cambios) se evalúa: X está en `seen`, así que no se adopta
    expect(e.noopGesture()).toBe(false);
    expect(revealed(e.working, 100, 100)).toBe(true);
    expect(revealed(e.working, 300, 100)).toBe(true);
  });
});

describe("fog-sync: estado", () => {
  it("recuerda las máscaras vistas con un tope", () => {
    let state = initialSync();
    for (let i = 0; i < SEEN_KEPT + 5; i++) state = didSave(state, `m${i}`);
    expect(state.seen).toHaveLength(SEEN_KEPT);
    expect(state.known).toBe(`m${SEEN_KEPT + 4}`);
  });

  it("la primera lectura se adopta y queda como conocida y vista", () => {
    const out = receive(initialSync(), A, false);
    expect(out.adopt).toBe(A);
    expect(out.state.known).toBe(A);
    expect(out.state.seen).toContain(A);
  });

  it("deshacer a una máscara antigua y guardarla la deja como la conocida", () => {
    let state = receive(initialSync(), S0, false).state;
    state = didSave(state, A);
    state = didSave(state, S0); // deshacer
    expect(state.known).toBe(S0);
    expect(receive(state, S0, false).adopt).toBeNull();
  });
});
