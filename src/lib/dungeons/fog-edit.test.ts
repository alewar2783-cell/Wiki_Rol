import { describe, expect, it } from "vitest";
import {
  adoptServerFog,
  canUndoPaint,
  clearPaint,
  commitPaint,
  commitStroke,
  hasPaint,
  isFogIdle,
  newFogEdit,
  reconcileEdits,
  restorePaint,
  saveFailed,
  saveSucceeded,
  undoPaint,
  wipePaint,
  type FogEdit,
} from "./fog-edit";

const EMPTY = "0000";
const A = "1000";
const B = "1200";
const C = "1210";

/** Arrancó un guardado entre `before` y `after` (sube `seq` y hay un texto viajando). */
const started = (before: FogEdit, after: FogEdit) =>
  after.sending !== null && after.seq === before.seq + 1;

describe("newFogEdit", () => {
  it("parte de la niebla del servidor si sirve para la grilla", () => {
    const edit = newFogEdit(A, 2, 2);
    expect(edit).toMatchObject({ shown: A, confirmed: A, sending: null, queued: null, seq: 0 });
    expect(edit.history.past).toEqual([]);
  });

  it("sin niebla (o con una que no sirve) parte de una vacía", () => {
    expect(newFogEdit(null, 2, 2).shown).toBe(EMPTY);
    expect(newFogEdit("1", 2, 2).shown).toBe(EMPTY);
    expect(newFogEdit("1x00", 2, 2).shown).toBe(EMPTY);
  });
});

describe("commitPaint", () => {
  it("muestra el trazo, arranca el guardado y recuerda cómo estaba para deshacer", () => {
    const before = newFogEdit(null, 2, 2);
    const edit = commitPaint(before, A);
    expect(started(before, edit)).toBe(true);
    expect(edit).toMatchObject({ shown: A, confirmed: EMPTY, sending: A, queued: null });
    expect(edit.history.past).toEqual([EMPTY]);
  });

  it("un trazo que no cambia nada ni guarda ni suma historia", () => {
    const edit = newFogEdit(A, 2, 2);
    expect(commitPaint(edit, A)).toBe(edit);
  });

  it("con un guardado en vuelo, el trazo siguiente espera; solo queda el más nuevo", () => {
    const first = commitPaint(newFogEdit(null, 2, 2), A);
    const second = commitPaint(first, B);
    expect(second.seq).toBe(first.seq); // no arrancó otro guardado
    expect(second).toMatchObject({ shown: B, sending: A, queued: B });
    const third = commitPaint(second, C);
    expect(third.seq).toBe(first.seq);
    expect(third).toMatchObject({ shown: C, sending: A, queued: C });
    expect(third.history.past).toEqual([EMPTY, A, B]);
  });
});

describe("saveSucceeded", () => {
  it("sin nada en espera, queda quieto y lo guardado pasa a ser lo confirmado", () => {
    const sent = commitPaint(newFogEdit(null, 2, 2), A);
    const edit = saveSucceeded(sent);
    expect(edit).toMatchObject({ confirmed: A, sending: null, queued: null, shown: A });
    expect(edit.seq).toBe(sent.seq);
    expect(isFogIdle(edit)).toBe(true);
  });

  it("con un trazo esperando, arranca ese (los dos guardados nunca van a la vez)", () => {
    const second = commitPaint(commitPaint(newFogEdit(null, 2, 2), A), B);
    const next = saveSucceeded(second);
    expect(started(second, next)).toBe(true);
    expect(next).toMatchObject({ confirmed: A, sending: B, queued: null });
    const done = saveSucceeded(next);
    expect(done.sending).toBeNull();
    expect(done.confirmed).toBe(B);
  });

  it("si lo que esperaba cambió de nuevo (deshacer), arranca lo último que se ve", () => {
    const second = commitPaint(commitPaint(newFogEdit(null, 2, 2), A), B);
    const undone = undoPaint(undoPaint(second)); // B -> A -> vacío
    expect(undone.shown).toBe(EMPTY);
    const next = saveSucceeded(undone);
    expect(next.sending).toBe(EMPTY);
  });

  it("si lo que esperaba coincide con lo recién confirmado, queda quieto", () => {
    const second = commitPaint(commitPaint(newFogEdit(null, 2, 2), A), B);
    const back = undoPaint(second); // vuelve a A, que es lo que ya viaja
    expect(back).toMatchObject({ shown: A, sending: A, queued: null });
    const edit = saveSucceeded(back);
    expect(isFogIdle(edit)).toBe(true);
  });
});

describe("saveFailed", () => {
  it("vuelve a lo último confirmado, suelta lo que esperaba y vacía el historial", () => {
    const second = commitPaint(commitPaint(newFogEdit(null, 2, 2), A), B);
    const edit = saveFailed(second);
    expect(edit).toMatchObject({ shown: EMPTY, confirmed: EMPTY, sending: null, queued: null });
    expect(edit.history.past).toEqual([]);
    expect(isFogIdle(edit)).toBe(true);
  });

  it("después de un fallo se puede pintar y guardar de nuevo (con otro seq)", () => {
    const sent = commitPaint(newFogEdit(null, 2, 2), A);
    const failed = saveFailed(sent);
    const again = commitPaint(failed, B);
    expect(again.sending).toBe(B);
    expect(again.seq).toBeGreaterThan(sent.seq);
  });

  it("si el guardado fallido venía detrás de uno confirmado, vuelve a ese", () => {
    const first = saveSucceeded(commitPaint(newFogEdit(null, 2, 2), A));
    const edit = saveFailed(commitPaint(first, B));
    expect(edit.shown).toBe(A);
  });
});

describe("undoPaint", () => {
  it("devuelve la niebla anterior y arranca su guardado", () => {
    const painted = saveSucceeded(commitPaint(newFogEdit(null, 2, 2), A));
    expect(canUndoPaint(painted)).toBe(true);
    const edit = undoPaint(painted);
    expect(edit.shown).toBe(EMPTY);
    expect(started(painted, edit)).toBe(true);
    expect(edit.history.past).toEqual([]);
    expect(canUndoPaint(edit)).toBe(false);
  });

  it("sin historia no hace nada", () => {
    const edit = newFogEdit(A, 2, 2);
    expect(undoPaint(edit)).toBe(edit);
  });

  it("recuerda hasta 20 trazos", () => {
    let edit = newFogEdit(null, 5, 5);
    for (let i = 0; i < 25; i++) {
      const next = "0".repeat(i) + "1" + "0".repeat(24 - i);
      edit = saveSucceeded(commitPaint(edit, next));
    }
    expect(edit.history.past).toHaveLength(20);
    let undone = 0;
    while (canUndoPaint(edit)) {
      edit = saveSucceeded(undoPaint(edit));
      undone++;
    }
    expect(undone).toBe(20);
  });
});

describe("clearPaint y wipePaint", () => {
  it("«Borrar pincel» deja todo sin pincelar, se puede deshacer y se guarda", () => {
    const edit = saveSucceeded(commitPaint(newFogEdit(null, 2, 2), B));
    const cleared = clearPaint(edit);
    expect(cleared.shown).toBe(EMPTY);
    expect(started(edit, cleared)).toBe(true);
    expect(undoPaint(saveSucceeded(cleared)).shown).toBe(B);
  });

  it("borrar lo que ya está vacío no hace nada", () => {
    const edit = newFogEdit(null, 2, 2);
    expect(clearPaint(edit)).toBe(edit);
  });

  it("«Ocultar piso» borra también el historial: deshacer no resucita lo que ya no corresponde", () => {
    const edit = saveSucceeded(commitPaint(newFogEdit(null, 2, 2), B));
    const wiped = wipePaint(edit);
    expect(wiped.shown).toBe(EMPTY);
    expect(wiped.history.past).toEqual([]);
    expect(started(edit, wiped)).toBe(true);
  });

  it("wipePaint sin niebla pintada no guarda nada", () => {
    const edit = newFogEdit(null, 2, 2);
    expect(wipePaint(edit).sending).toBeNull();
  });
});

describe("hasPaint", () => {
  it("dice si hay algo pintado en lo que se ve", () => {
    expect(hasPaint(newFogEdit(null, 2, 2))).toBe(false);
    expect(hasPaint(newFogEdit("0020", 2, 2))).toBe(true);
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
    const edit = saveSucceeded(commitPaint(newFogEdit(null, 2, 2), A));
    expect(adoptServerFog(edit, A, 2, 2)).toBe(edit);
  });

  it("con un guardado en vuelo no pisa lo que se ve", () => {
    const edit = commitPaint(newFogEdit(null, 2, 2), A);
    expect(adoptServerFog(edit, EMPTY, 2, 2)).toBe(edit);
  });

  it("si el piso cambió de tamaño, parte de una niebla vacía del tamaño nuevo", () => {
    const edit = newFogEdit(A, 2, 2);
    expect(adoptServerFog(edit, null, 3, 2).shown).toBe("000000");
  });

  it("conserva el contador de guardados", () => {
    const edit = saveSucceeded(commitPaint(newFogEdit(null, 2, 2), A));
    expect(adoptServerFog(edit, B, 2, 2).seq).toBe(edit.seq);
  });
});

describe("reconcileEdits", () => {
  it("adapta la edición quieta del piso que se mira y suelta las quietas de otros pisos", () => {
    const mine = newFogEdit(A, 2, 2);
    const other = newFogEdit(B, 2, 2);
    const next = reconcileEdits({ f1: mine, f2: other }, "f1", C, 2, 2);
    expect(Object.keys(next)).toEqual(["f1"]);
    expect(next.f1?.shown).toBe(C);
  });

  it("deja la edición de otro piso que todavía guarda (para recibir su resultado)", () => {
    const sending = commitPaint(newFogEdit(null, 2, 2), A);
    const next = reconcileEdits({ f2: sending }, "f1", null, 2, 2);
    expect(next.f2).toBe(sending);
  });

  it("no inventa una edición para el piso que se mira", () => {
    expect(reconcileEdits({}, "f1", A, 2, 2)).toEqual({});
  });
});

describe("epoch y commitStroke (un trazo no resucita un guardado que falló)", () => {
  it("el epoch sube cuando un fallo devuelve la niebla a lo confirmado", () => {
    const sent = commitPaint(newFogEdit(null, 2, 2), A);
    expect(newFogEdit(null, 2, 2).epoch).toBe(0);
    expect(saveFailed(sent).epoch).toBe(sent.epoch + 1);
  });

  it("el epoch sube cuando el servidor cambia lo que se ve, y no si todo sigue igual", () => {
    const edit = newFogEdit(A, 2, 2);
    expect(adoptServerFog(edit, B, 2, 2).epoch).toBe(edit.epoch + 1);
    expect(adoptServerFog(edit, A, 2, 2).epoch).toBe(edit.epoch);
  });

  it("guardar bien, deshacer o pintar no cambian el epoch", () => {
    const painted = commitPaint(newFogEdit(null, 2, 2), A);
    expect(painted.epoch).toBe(0);
    expect(saveSucceeded(painted).epoch).toBe(0);
    expect(undoPaint(saveSucceeded(painted)).epoch).toBe(0);
  });

  it("con el mismo epoch que al empezar el trazo, se aplica como un commitPaint", () => {
    const edit = newFogEdit(null, 2, 2);
    expect(commitStroke(edit, A, edit.epoch)).toEqual(commitPaint(edit, A));
  });

  it("si un guardado falló mientras se pintaba, el trazo se descarta (no resucita lo que falló)", () => {
    const start = commitPaint(newFogEdit(null, 2, 2), A); // A viaja
    const epochAtStart = start.epoch;
    const failed = saveFailed(start); // falla mientras el GM arrastra
    // el trazo se armó sobre A (que ya no existe): «1210» lo traería de vuelta
    expect(commitStroke(failed, C, epochAtStart)).toBe(failed);
    expect(failed.shown).toBe(EMPTY);
  });

  it("si el servidor cambió la niebla mientras se pintaba, el trazo se descarta", () => {
    const edit = newFogEdit(A, 2, 2);
    const epochAtStart = edit.epoch;
    const adopted = adoptServerFog(edit, B, 2, 2);
    expect(commitStroke(adopted, C, epochAtStart)).toBe(adopted);
  });
});

describe("restorePaint", () => {
  it("repone lo borrado por wipePaint y arranca su guardado", () => {
    const before = saveSucceeded(commitPaint(newFogEdit(null, 2, 2), B));
    const wiped = saveSucceeded(wipePaint(before));
    const restored = restorePaint(wiped, B);
    expect(restored.shown).toBe(B);
    expect(started(wiped, restored)).toBe(true);
  });

  it("no pisa lo pintado después", () => {
    const after = saveSucceeded(commitPaint(newFogEdit(null, 2, 2), "0020"));
    const restored = restorePaint(after, "1010");
    expect(restored.shown).toBe("1020");
  });

  it("con otro largo no cambia nada", () => {
    const edit = newFogEdit(null, 2, 2);
    expect(restorePaint(edit, "111111")).toBe(edit);
  });
});
