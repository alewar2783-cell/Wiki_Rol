import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { esDungeons } from "@/i18n/dungeons";
import type { PlayerDungeon, PlayerRoom } from "@/lib/dungeons/player-types";
import { PlayerPanelView } from "./player-panel";

const room = (id: string, x: number, y: number, extra: Partial<PlayerRoom> = {}): PlayerRoom => ({
  id,
  x,
  y,
  w: 2,
  h: 2,
  name: `Sala ${id}`,
  roomType: "chamber",
  light: "lit",
  readAloud: "",
  ...extra,
});

// Un piso de 6x4 con todo visible salvo la última fila
const base = (extra: Partial<PlayerDungeon> = {}): PlayerDungeon => ({
  dungeon: { id: "d1", name: "Cripta" },
  playthroughId: "pt1",
  floors: [{ id: "f1", name: "Piso 1", cols: 6, rows: 4, position: "a0" }],
  floorId: "f1",
  cols: 6,
  rows: 4,
  visible: "1".repeat(18) + "0".repeat(6),
  rooms: [room("a", 0, 0), room("b", 3, 0), room("c", 0, 2)],
  doors: [],
  pins: [],
  tokens: [],
  partyRoomId: null,
  ...extra,
});

const render = (data: PlayerDungeon, compact = false) =>
  renderToStaticMarkup(<PlayerPanelView data={data} compact={compact} />);

describe("PlayerPanelView", () => {
  it("lista las salas reveladas en orden de lectura", () => {
    const html = render(base());
    expect(html.indexOf("Sala a")).toBeGreaterThan(-1);
    expect(html.indexOf("Sala a")).toBeLessThan(html.indexOf("Sala b"));
    expect(html.indexOf("Sala b")).toBeLessThan(html.indexOf("Sala c"));
    expect(html).toContain(esDungeons.player.panelTitle);
  });

  it("la sala del grupo va primero y marcada", () => {
    const html = render(base({ partyRoomId: "b" }));
    expect(html.indexOf("Sala b")).toBeLessThan(html.indexOf("Sala a"));
    expect(html).toContain('data-panel-party="b"');
    expect(html).not.toContain('data-panel-party="a"');
    expect(html).toContain(esDungeons.player.partyHere);
  });

  it("el texto para leer en voz alta va como texto (escapado) y respeta los saltos de línea", () => {
    const html = render(
      base({ rooms: [room("a", 0, 0, { readAloud: 'Una <b>voz</b>\nresuena & "algo"' })] }),
    );
    expect(html).toContain(esDungeons.player.readAloud);
    expect(html).toContain("whitespace-pre-wrap");
    expect(html).not.toContain("<b>");
    expect(html).toContain("&lt;b&gt;voz&lt;/b&gt;");
    expect(html).toContain("&amp;");
  });

  it("una sala sin texto lo dice, sin inventar nada", () => {
    expect(render(base())).toContain(esDungeons.player.noReadAloud);
  });

  it("un nombre de sala vacío usa el nombre por defecto y los nombres se escapan", () => {
    const html = render(
      base({ rooms: [room("a", 0, 0, { name: "" }), room("b", 3, 0, { name: "<i>x</i>" })] }),
    );
    expect(html).toContain(esDungeons.defaultRoomName);
    expect(html).not.toContain("<i>");
    expect(html).toContain("&lt;i&gt;");
  });

  it("muestra el tipo y la luz de la sala", () => {
    const html = render(base({ rooms: [room("a", 0, 0, { roomType: "boss", light: "dim" })] }));
    expect(html).toContain(esDungeons.roomTypes.boss);
    expect(html).toContain(esDungeons.lights.dim);
  });

  it("los pines visibles de cada sala; los resueltos, tachados", () => {
    const html = render(
      base({
        pins: [
          { id: "p1", x: 1, y: 0, pinType: "loot", label: "Cofre", quantity: 3, resolved: false },
          { id: "p2", x: 0, y: 1, pinType: "enemy", label: "", quantity: null, resolved: true },
        ],
      }),
    );
    expect(html).toContain("Cofre");
    expect(html).toContain(esDungeons.player.quantity(3));
    expect(html).toContain(esDungeons.pinKinds.enemy);
    expect(html).toContain("line-through");
    expect(html).toContain(esDungeons.player.resolved);
    expect(html.match(/line-through/g)).toHaveLength(1);
  });

  it("un pin sobre una casilla tapada no aparece, aunque caiga en una sala revelada", () => {
    const html = render(
      base({
        rooms: [room("a", 0, 2)],
        pins: [
          {
            id: "p1",
            x: 0,
            y: 3,
            pinType: "loot",
            label: "OCULTO",
            quantity: null,
            resolved: false,
          },
        ],
      }),
    );
    expect(html).not.toContain("OCULTO");
  });

  it("los pines sin lugar fijo van aparte, bajo «Otros hallazgos»", () => {
    const html = render(
      base({
        pins: [
          {
            id: "p1",
            x: null,
            y: null,
            pinType: "note",
            label: "Suelto",
            quantity: null,
            resolved: false,
          },
        ],
      }),
    );
    expect(html).toContain(esDungeons.player.loosePins);
    expect(html).toContain("Suelto");
    expect(render(base())).not.toContain(esDungeons.player.loosePins);
  });

  it("sin salas reveladas dice que todavía no se reveló nada", () => {
    const html = render(base({ rooms: [], visible: "0".repeat(24) }));
    expect(html).toContain(esDungeons.player.nothingYet);
  });

  it("una sala sin casillas visibles no se lista (ni su texto)", () => {
    const html = render(
      base({
        rooms: [room("a", 0, 2, { readAloud: "SECRETO-LEER" }), room("b", 3, 0)],
        visible: "111111" + "111111" + "000000" + "000000",
      }),
    );
    expect(html).not.toContain("SECRETO-LEER");
    expect(html).not.toContain("Sala a");
    expect(html).toContain("Sala b");
  });

  it("compacto: una variante más chica para la pantalla completa", () => {
    expect(render(base(), true)).toContain('data-compact="true"');
    expect(render(base(), false)).not.toContain("data-compact");
  });
});
