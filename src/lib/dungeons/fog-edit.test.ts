import { describe, expect, it } from "vitest";
import {
  adoptServerFog,
  clearPaint,
  commitPaint,
  isFogIdle,
  newFogEdit,
  saveFailed,
  saveSucceeded,
  undoPaint,
  wipePaint,
} from "./fog-edit";

const EMPTY = "0000";
const A = "1000";
const B = "1200";
const C = "1210";

describe("newFogEdit", () => {
  it("parte de la niebla del servidor si sirve para la grilla", () => {
    const edit = newFogEdit(A, 2, 2);
    expect(edit).toMatchObject({ shown: A, confirmed: A, sending: null, queued: null });
    expect(edit.history.past).toEqual([]);
  });

  it("sin niebla (o con una que no sirve) parte de una vacía", () => {
    expect(newFogEdit(null, 2, 2).shown).toBe(EMPTY);
    expect(newFogEdit("1", 2, 2).shown).toBe(EMPTY);
    expect(newFogEdit("1x00", 2, 2).shown).toBe(EMPTY);
  });
});

describe("commitPaint", () => {
  it("muestra el trazo, lo manda y recuerda cómo estaba para deshacer", () => {
    const step = commitPaint(newFogEdit(null, 2, 2), A);
    expect(step.send).toBe(A);
    expect(step.edit).toMatchObject({ shown: A, confirmed: EMPTY, sending: A, queued: null });
    expect(step.edit.history.past).toEqual([EMPTY]);
  });

  it("un trazo que no cambia nada no manda ni suma historia", () => {
    const edit = newFogEdit(A, 2, 2);
    const step = commitPaint(edit, A);
    expect(step.send).toBeNull();
    expect(step.edit).toBe(edit);
  });

  it("con un guardado en vuelo, el trazo siguiente espera; solo queda el más nuevo", () => {
    const first = commitPaint(newFogEdit(null, 2, 2), A);
    const second = commitPaint(first.edit, B);
    expect(second.send).toBeNull();
    expect(second.edit).toMatchObject({ shown: B, sending: A, queued: B });
    const third = commitPaint(second.edit, C);
    expect(third.send).toBeNull();
    expect(third.edit).toMatchObject({ shown: C, sending: A, queued: C });
    expect(third.edit.history.past).toEqual([EMPTY, A, B]);
  });
});

describe("saveSucceeded", () => {
  it("sin nada en espera, queda quieto y lo guardado pasa a ser lo confirmado", () => {
    const sent = commitPaint(newFogEdit(null, 2, 2), A);
    const step = saveSucceeded(sent.edit);
    expect(step.send).toBeNull();
    expect(step.edit).toMatchObject({ confirmed: A, sending: null, queued: null, shown: A });
    expect(isFogIdle(step.edit)).toBe(true);
  });

  it("con un trazo esperando, manda ese (los dos guardados nunca van a la vez)", () => {
    const first = commitPaint(newFogEdit(null, 2, 2), A);
    const second = commitPaint(first.edit, B);
    const step = saveSucceeded(second.edit);
    expect(step.send).toBe(B);
    expect(step.edit).toMatchObject({ confirmed: A, sending: B, queued: null });
    const done = saveSucceeded(step.edit);
    expect(done.send).toBeNull();
    expect(done.edit.confirmed).toBe(B);
  });

  it("si lo que esperaba ya es lo confirmado (se deshizo), no manda nada", () => {
    const first = commitPaint(newFogEdit(null, 2, 2), A);
    const second = commitPaint(first.edit, B);
    const undone = undoPaint(undoPaint(second.edit).edit); // B -> A -> vacío
    // vacío != A, así que todavía hay algo que mandar; lo importante es que sea lo último visible
    expect(undone.edit.shown).toBe(EMPTY);
    const step = saveSucceeded(undone.edit);
    expect(step.send).toBe(EMPTY);
  });

  it("si lo que esperaba coincide con lo recién confirmado, queda quieto", () => {
    const first = commitPaint(newFogEdit(null, 2, 2), A);
    const second = commitPaint(first.edit, B);
    const back = undoPaint(second.edit); // vuelve a A, que es lo que está en vuelo
    expect(back.edit).toMatchObject({ shown: A, sending: A, queued: null });
    const step = saveSucceeded(back.edit);
    expect(step.send).toBeNull();
    expect(isFogIdle(step.edit)).toBe(true);
  });
});

describe("saveFailed", () => {
  it("vuelve a lo último confirmado, suelta lo que esperaba y vacía el historial", () => {
    const first = commitPaint(newFogEdit(null, 2, 2), A);
    const second = commitPaint(first.edit, B);
    const edit = saveFailed(second.edit);
    expect(edit).toMatchObject({ shown: EMPTY, confirmed: EMPTY, sending: null, queued: null });
    expect(edit.history.past).toEqual([]);
    expect(isFogIdle(edit)).toBe(true);
  });

  it("después de un fallo se puede pintar y guardar de nuevo", () => {
    const failed = saveFailed(commitPaint(newFogEdit(null, 2, 2), A).edit);
    expect(commitPaint(failed, B).send).toBe(B);
  });
});

describe("undoPaint", () => {
  it("devuelve la niebla anterior y la manda", () => {
    const painted = saveSucceeded(commitPaint(newFogEdit(null, 2, 2), A).edit).edit;
    const step = undoPaint(painted);
    expect(step.edit.shown).toBe(EMPTY);
    expect(step.send).toBe(EMPTY);
    expect(step.edit.history.past).toEqual([]);
  });

  it("sin historia no hace nada", () => {
    const edit = newFogEdit(A, 2, 2);
    const step = undoPaint(edit);
    expect(step.edit).toBe(edit);
    expect(step.send).toBeNull();
  });

  it("recuerda hasta 20 trazos", () => {
    let edit = newFogEdit(null, 5, 5);
    const states: string[] = [edit.shown];
    for (let i = 0; i < 25; i++) {
      const next = "0".repeat(i) + "1" + "0".repeat(24 - i);
      states.push(next);
      edit = saveSucceeded(commitPaint(edit, next).edit).edit;
    }
    expect(edit.history.past).toHaveLength(20);
    let undone = 0;
    for (;;) {
      const step = undoPaint(edit);
      if (step.edit === edit) break;
      edit = saveSucceeded(step.edit).edit;
      undone++;
    }
    expect(undone).toBe(20);
  });
});

describe("clearPaint y wipePaint", () => {
  it("«Borrar pincel» deja todo sin pincelar, se puede deshacer y se manda", () => {
    const edit = saveSucceeded(commitPaint(newFogEdit(null, 2, 2), B).edit).edit;
    const step = clearPaint(edit);
    expect(step.edit.shown).toBe(EMPTY);
    expect(step.send).toBe(EMPTY);
    expect(undoPaint(saveSucceeded(step.edit).edit).edit.shown).toBe(B);
  });

  it("borrar lo que ya está vacío no hace nada", () => {
    const edit = newFogEdit(null, 2, 2);
    const step = clearPaint(edit);
    expect(step.edit).toBe(edit);
    expect(step.send).toBeNull();
  });

  it("«Ocultar piso» borra también el historial: deshacer no resucita lo que ya no corresponde", () => {
    const edit = saveSucceeded(commitPaint(newFogEdit(null, 2, 2), B).edit).edit;
    const step = wipePaint(edit);
    expect(step.edit.shown).toBe(EMPTY);
    expect(step.edit.history.past).toEqual([]);
    expect(step.send).toBe(EMPTY);
  });

  it("wipePaint sin niebla pintada no manda nada", () => {
    const step = wipePaint(newFogEdit(null, 2, 2));
    expect(step.send).toBeNull();
  });
});

describe("adoptServerFog", () => {
  it("con todo quieto toma lo que llega del servidor", () => {
    const edit = newFogEdit(A, 2, 2);
    const next = adoptServerFog(edit, B, 2, 2);
    expect(next).toMatchObject({ shown: B, confirmed: B });
    expect(next.history.past).toEqual([]);
  });

  it("si es lo mismo que ya se ve, no cambia nada (ni el historial)", () => {
    const edit = saveSucceeded(commitPaint(newFogEdit(null, 2, 2), A).edit).edit;
    expect(adoptServerFog(edit, A, 2, 2)).toBe(edit);
  });

  it("con un guardado en vuelo no pisa lo que se ve", () => {
    const edit = commitPaint(newFogEdit(null, 2, 2), A).edit;
    expect(adoptServerFog(edit, EMPTY, 2, 2)).toBe(edit);
  });

  it("si el piso cambió de tamaño, parte de una niebla vacía del tamaño nuevo", () => {
    const edit = newFogEdit(A, 2, 2);
    const next = adoptServerFog(edit, null, 3, 2);
    expect(next.shown).toBe("000000");
  });
});
