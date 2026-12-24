import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  changesBetween,
  duplicateItems,
  type EditItem,
  moveItems,
  removeItems,
  renameMark,
  resizeItems,
} from "./edit";
import { EditSession, type OpenAtlas, SAVE_AFTER_MS, type SaveResult } from "./edit-session";
import { engineId, markIdOf } from "./engine-data";
import { type AtlasEdit, atlasEditSchema } from "./shapes";
import { type Atlas, atlasSchema } from "./types";

const uuid = (n: number) => `e1d00000-0000-4000-8000-0000000000${String(n).padStart(2, "0")}`;
const [WORLD, FOREST, TOWN, TOWER, WOODS, ISLE] = [1, 2, 11, 12, 13, 14].map(uuid) as [
  string,
  string,
  string,
  string,
  string,
  string,
];
const place = (x: number, y: number) => ({ tipo: "pueblo", pieza: "pueblo", x, y, ancho: 30 });
const mark = (id: string, name: string, data: object, kind = "place") => ({
  id,
  kind,
  name,
  page: null,
  shown: true,
  data,
});
const triangle = [
  [0, 0],
  [9, 0],
  [9, 9],
];
/** Un mundo y un bosque adentro, diez veces más detallado. La aldea se ve en los dos. */
const sample = (): Atlas =>
  atlasSchema.parse({
    root: WORLD,
    focus: WORLD,
    gm: true,
    maps: [
      {
        id: WORLD,
        name: "Mundo",
        ground: uuid(90),
        parent: null,
        drawing: { relieve: [{ pieza: "monte", x: 5, y: 5, ancho: 40 }], calles: [], muros: [] },
        marks: [
          mark(TOWN, "Aldea", place(100, 100)),
          mark(TOWER, "Torre", place(200, 100)),
          mark(WOODS, "Bosque", { color: "#3f8a58", puntos: triangle }, "zone"),
          mark(ISLE, "Isla", { caja: [0, 0, 1, 1], costa: [] }, "island"),
        ],
        roads: [{ from: TOWN, to: TOWER, via: [[150, 100]] }],
      },
      {
        id: FOREST,
        name: "Bosque",
        ground: uuid(91),
        parent: { id: WORLD, mark: WOODS, x: 100, y: 100, scale: 10 },
        drawing: {},
        marks: [mark(TOWN, "Aldea", place(500, 500))],
        roads: [],
      },
    ],
  });
const scaleOf = (id: string) => (id === FOREST ? 0.1 : 1);
const pick = (id: string): EditItem => ({ mapId: WORLD, kind: "mark", id });
const spot = (atlas: Atlas, map: number, id: string) =>
  atlas.maps[map]!.marks.find((one) => one.id === id)!.data;

describe("editar un atlas", () => {
  it("mueve un lugar en todos sus mapas, y sus caminos lo acompañan", () => {
    const next = moveItems(sample(), [pick(TOWN)], [10, -4], scaleOf);
    expect(spot(next, 0, TOWN)).toMatchObject({ x: 110, y: 96 });
    expect(spot(next, 1, TOWN)).toMatchObject({ x: 600, y: 460 });
    expect(next.maps[0]!.roads[0]!.via).toEqual([[155, 98]]);
    expect(spot(next, 0, TOWER)).toMatchObject({ x: 200, y: 100 });
  });

  it("mover no cambia los mapas que no lo tienen", () => {
    const before = sample();
    const next = moveItems(before, [pick(TOWER)], [1, 1], scaleOf);
    expect(next.maps[1]).toBe(before.maps[1]);
    expect(moveItems(before, [pick(WOODS)], [1, 1], scaleOf)).toBe(before); // una zona no se arrastra entera
  });

  it("quita un lugar con sus caminos, pero no una isla ni lo que tiene un mapa adentro", () => {
    const before = sample();
    const next = removeItems(before, [pick(TOWN), pick(WOODS), pick(ISLE)]);
    expect(next.maps.map((map) => map.marks.map((one) => one.name))).toEqual([
      ["Torre", "Bosque", "Isla"],
      [],
    ]);
    expect(next.maps[0]!.roads).toEqual([]);
    expect(removeItems(before, [pick(WOODS)])).toBe(before);
  });

  it("una copia es un lugar nuevo y oculto", () => {
    const { atlas, items } = duplicateItems(sample(), [pick(TOWER)], [5, 5], scaleOf);
    const copy = atlas.maps[0]!.marks.at(-1)!;
    expect(items).toEqual([pick(copy.id)]);
    expect(copy).toMatchObject({ name: "Torre", shown: false, data: { x: 205, y: 105 } });
    expect(copy.id).not.toBe(TOWER);
  });

  it("agranda solo en el mapa donde se eligió", () => {
    const next = resizeItems(sample(), [pick(TOWN)], 2);
    expect([spot(next, 0, TOWN).ancho, spot(next, 1, TOWN).ancho]).toEqual([60, 30]);
  });

  it("manda a guardar solo lo que cambió, en la forma que espera la base", () => {
    const before = sample();
    let next = moveItems(before, [pick(TOWN)], [10, 0], scaleOf);
    next = renameMark(next, TOWER, "  Torre rota ");
    const changes = changesBetween(before, removeItems(next, [pick(TOWN)]));
    expect(changes.marks).toEqual([{ id: TOWER, kind: "place", name: "Torre rota", rename: true }]);
    expect(changes.maps).toEqual([
      { id: WORLD, spots: [], gone: [TOWN], roads: [] },
      { id: FOREST, spots: [], gone: [TOWN] },
    ]);
    const maps = changesBetween(before, next).maps.map((map) => ({
      ...map,
      bases: [uuid(50)],
      next: uuid(51),
    }));
    expect(atlasEditSchema.safeParse({ marks: changes.marks, maps }).error).toBeUndefined();
    expect(maps.map((map) => map.spots.map((one) => one.mark))).toEqual([[TOWN], [TOWN]]);
    expect(changesBetween(before, sample())).toEqual({ marks: [], maps: [] });
  });

  it("el id del motor vuelve a ser el de la marca", () => {
    expect(markIdOf(engineId(TOWN))).toBe(TOWN);
  });
});

/** Una base de mentira: guarda por revisión, como `save_atlas_edit`. */
class FakeServer {
  revisions: Record<string, string> = { [WORLD]: uuid(50), [FOREST]: uuid(51) };
  atlas = sample();
  sent: AtlasEdit[] = [];
  /** Qué hace el próximo guardado: responder, no llegar, o llegar sin que vuelva la respuesta. */
  mode: "ok" | "lost" | "unanswered" = "ok";
  open = async (): Promise<OpenAtlas> => ({
    atlas: structuredClone(this.atlas),
    revisions: { ...this.revisions },
  });
  save = async (edit: AtlasEdit): Promise<SaveResult> => {
    const { mode } = this;
    this.mode = "ok";
    if (mode === "lost") throw new Error("sin internet");
    const conflicts = edit.maps
      .filter((map) => !map.bases.includes(this.revisions[map.id]!))
      .map((map) => map.id);
    if (conflicts.length > 0) return { ok: true, conflicts };
    this.sent.push(edit);
    for (const map of edit.maps) {
      this.revisions[map.id] = map.next;
      const target = this.atlas.maps.find((one) => one.id === map.id)!;
      for (const { mark: id, data } of map.spots)
        target.marks.find((one) => one.id === id)!.data = data;
    }
    if (mode === "unanswered") throw new Error("se cortó");
    return { ok: true, conflicts: [] };
  };
  /** Otra pestaña mueve algo. */
  async other(id: string, map = WORLD) {
    const now = await this.open();
    const at = this.atlas.maps.findIndex((one) => one.id === map);
    this.atlas = moveItems(now.atlas, [pick(id)], [0, 50], scaleOf);
    this.revisions[this.atlas.maps[at]!.id] = crypto.randomUUID();
  }
}

describe("guardar lo editado", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());
  const begin = async () => {
    const server = new FakeServer();
    const session = new EditSession(await server.open(), server);
    const move = (id: string, by = 10) =>
      session.change(moveItems(session.getState().atlas, [pick(id)], [by, 0], scaleOf));
    return { server, session, move };
  };

  it("guarda solo, un rato después del último cambio, y sin repetir", async () => {
    const { server, session, move } = await begin();
    move(TOWER);
    move(TOWER);
    expect(session.getState()).toMatchObject({ status: "saving", canUndo: true });
    await vi.advanceTimersByTimeAsync(SAVE_AFTER_MS);
    expect(server.sent).toHaveLength(1);
    expect(spot(server.atlas, 0, TOWER).x).toBe(220);
    expect(session.getState().status).toBe("saved");
    session.undo();
    expect(await session.flush()).toBe(true);
    expect(spot(server.atlas, 0, TOWER).x).toBe(210);
  });

  it("si otra pestaña cambió ese mapa, no pisa nada y pregunta", async () => {
    const { server, session, move } = await begin();
    await server.other(TOWN);
    move(TOWER);
    expect(await session.flush()).toBe(false);
    expect(session.getState()).toMatchObject({ status: "conflict", conflicts: [WORLD] });
    expect(server.sent).toHaveLength(0);
    move(TOWER); // seguir editando no guarda hasta que se elija
    await vi.advanceTimersByTimeAsync(SAVE_AFTER_MS * 2);
    expect(server.sent).toHaveLength(0);
    await session.takeTheirs();
    expect(session.getState()).toMatchObject({ status: "saved", canUndo: false });
    expect(spot(session.getState().atlas, 0, TOWER).x).toBe(200);
    expect(spot(session.getState().atlas, 0, TOWN).y).toBe(150);
  });

  it("al volver a la pantalla trae lo que cambió, y si no cambió nada deja «Deshacer»", async () => {
    const { server, session, move } = await begin();
    move(TOWER);
    await session.flush();
    await session.refresh();
    expect(session.getState().canUndo).toBe(true);
    await server.other(TOWN);
    await session.refresh();
    expect(session.getState()).toMatchObject({ status: "saved", canUndo: false });
    expect(spot(session.getState().atlas, 0, TOWN).y).toBe(150);
  });

  it("«Quedarme con lo mío» pisa los mapas que cambié y conserva los demás", async () => {
    const { server, session, move } = await begin();
    await server.other(TOWN, FOREST);
    server.revisions[WORLD] = crypto.randomUUID();
    move(TOWER);
    await session.flush();
    await session.keepMine();
    expect(session.getState().status).toBe("saved");
    expect(server.sent.map((edit) => edit.maps.map((map) => map.id))).toEqual([[WORLD]]);
    expect(spot(session.getState().atlas, 1, TOWN).y).toBe(1000);
  });

  it("si se corta después de guardar, reconoce su propio cambio aunque ya se haya deshecho", async () => {
    const { server, session, move } = await begin();
    server.mode = "unanswered";
    move(TOWER);
    await session.flush();
    expect(session.getState().status).toBe("offline");
    session.undo();
    expect(await session.flush()).toBe(true);
    expect(spot(server.atlas, 0, TOWER).x).toBe(200);
  });

  it("sin internet vuelve a intentar solo", async () => {
    const { server, session, move } = await begin();
    server.mode = "lost";
    move(TOWER);
    await session.flush();
    await vi.advanceTimersByTimeAsync(5000);
    expect(session.getState().status).toBe("saved");
    expect(spot(server.atlas, 0, TOWER).x).toBe(210);
  });
});
