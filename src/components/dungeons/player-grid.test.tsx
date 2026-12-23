import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { esDungeons } from "@/i18n/dungeons";
import type { PlayerDungeon, PlayerRoom } from "@/lib/dungeons/player-types";
import { PlayerGridView } from "./player-grid";

const room = (
  id: string,
  x: number,
  y: number,
  w: number,
  h: number,
  extra: Partial<PlayerRoom> = {},
): PlayerRoom => ({
  id,
  x,
  y,
  w,
  h,
  name: `Sala ${id}`,
  roomType: "chamber",
  light: "lit",
  readAloud: "",
  ...extra,
});

// Un piso de 6x4: la sala r1 (columnas 0-2, filas 0-1) y la sala r2 (columnas 4-5, filas 1-2)
const base = (extra: Partial<PlayerDungeon> = {}): PlayerDungeon => ({
  dungeon: { id: "d1", name: "Cripta" },
  playthroughId: "pt1",
  floors: [{ id: "f1", name: "Piso 1", cols: 6, rows: 4, position: "a0" }],
  floorId: "f1",
  cols: 6,
  rows: 4,
  // fila 0: 111000 · fila 1: 111011 · fila 2: 000011 · fila 3: 000000
  visible: "111000" + "111011" + "000011" + "000000",
  rooms: [room("r1", 0, 0, 3, 2), room("r2", 4, 1, 2, 2)],
  doors: [],
  pins: [],
  tokens: [],
  partyRoomId: null,
  ...extra,
});

const render = (data: PlayerDungeon, cell = 40) =>
  renderToStaticMarkup(<PlayerGridView data={data} cell={cell} />);

const tag = (html: string, name: string, attr: string) =>
  new RegExp(`<${name}[^>]*${attr}[^>]*>`).exec(html)?.[0] ?? "";

describe("PlayerGridView: qué se dibuja", () => {
  it("un SVG del tamaño del piso, con fondo oscuro y solo las casillas visibles con color de suelo", () => {
    const html = render(base());
    expect(html).toContain('width="240"');
    expect(html).toContain('height="160"');
    expect(html).toContain('fill="var(--wiki-bg)"');
    // Una tira por fila visible: fila 0 (3), fila 1 (3 y 2), fila 2 (2)
    expect(html.match(/data-visible-run=/g)).toHaveLength(4);
    expect(html).toContain('data-visible-run="0,0,3"');
    expect(html).toContain('data-visible-run="4,1,2"');
    expect(html).not.toContain('data-visible-run="3,');
  });

  it("las salas reveladas llevan nombre y borde; el nombre va como texto de SVG", () => {
    const html = render(base());
    expect(html).toContain('data-room-id="r1"');
    expect(html).toContain('data-room-id="r2"');
    expect(html).toContain(">Sala r1<");
    expect(html).toContain(">Sala r2<");
  });

  it("el texto del GM se escapa: nunca se interpreta como HTML", () => {
    const html = render(
      base({ rooms: [room("r1", 0, 0, 3, 2, { name: '<img src=x onerror="alert(1)">' })] }),
    );
    expect(html).not.toContain("<img");
    expect(html).toContain("&lt;img");
  });

  it("un nombre vacío usa el nombre por defecto", () => {
    expect(render(base({ rooms: [room("r1", 0, 0, 3, 2, { name: "" })] }))).toContain(
      `>${esDungeons.defaultRoomName}<`,
    );
  });

  it("no dibuja el texto para leer en voz alta (eso va en el panel)", () => {
    const html = render(base({ rooms: [room("r1", 0, 0, 3, 2, { readAloud: "SECRETO-LEER" })] }));
    expect(html).not.toContain("SECRETO-LEER");
  });
});

describe("PlayerGridView: lo que NO se dibuja", () => {
  it("con todas las casillas en '0' no se dibuja ningún contenido, aunque los datos lo traigan", () => {
    const html = render(
      base({
        visible: "0".repeat(24),
        doors: [{ id: "dx", x: 1, y: 1, side: "n", kind: "normal", open: false }],
        pins: [
          {
            id: "pn",
            x: 1,
            y: 0,
            pinType: "loot",
            label: "TESORO-OCULTO",
            quantity: 3,
            resolved: false,
          },
        ],
        tokens: [{ id: "t1", label: "Lyra", col: 1, row: 0, colorIndex: 0 }],
        partyRoomId: "r1",
      }),
    );
    expect(html).not.toContain("data-visible-run");
    expect(html).not.toContain("data-room-id");
    expect(html).not.toContain("Sala r1");
    expect(html).not.toContain("TESORO-OCULTO");
    expect(html).not.toContain("data-pin-id");
    expect(html).not.toContain("data-token-id");
    expect(html).not.toContain("data-party-token");
    expect(html).not.toContain("data-door=");
    expect(html).toContain('fill="var(--wiki-bg)"');
  });

  it("una sala sin ninguna casilla visible no deja ni contorno ni nombre", () => {
    const html = render(base({ visible: "000000" + "000011" + "000011" + "000000" }));
    expect(html).not.toContain('data-room-id="r1"');
    expect(html).not.toContain("Sala r1");
    expect(html).toContain('data-room-id="r2"');
  });

  it("la parte tapada de una sala visible no se dibuja como sala", () => {
    // r1 con la columna 2 tapada: sus tiras llegan solo hasta la columna 1
    const html = render(base({ visible: "110000" + "110011" + "000011" + "000000" }));
    expect(html).toContain('data-room-run="0,0,2"');
    expect(html).not.toContain('data-room-run="0,0,3"');
  });

  it("un pin sobre una casilla tapada no se dibuja", () => {
    const html = render(
      base({
        pins: [
          { id: "ok", x: 1, y: 0, pinType: "loot", label: "", quantity: null, resolved: false },
          { id: "oculto", x: 3, y: 0, pinType: "loot", label: "", quantity: null, resolved: false },
        ],
      }),
    );
    expect(html).toContain('data-pin-id="ok"');
    expect(html).not.toContain("oculto");
  });

  it("un pin sin lugar fijo no se dibuja en el plano", () => {
    const html = render(
      base({
        pins: [
          {
            id: "suelto",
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
    expect(html).not.toContain("data-pin-id");
  });

  it("una ficha sobre una casilla tapada no se dibuja", () => {
    const html = render(
      base({
        tokens: [
          { id: "t1", label: "Lyra", col: 1, row: 0, colorIndex: 0 },
          { id: "t2", label: "Bruno", col: 5, row: 3, colorIndex: 1 },
        ],
      }),
    );
    expect(html).toContain('data-token-id="t1"');
    expect(html).not.toContain('data-token-id="t2"');
  });
});

describe("PlayerGridView: la sala del grupo y las fichas", () => {
  it("destaca la sala del grupo con su marca y la ficha del grupo; las demás no", () => {
    const html = render(base({ partyRoomId: "r1" }));
    expect(html).toContain('data-room-party="r1"');
    expect(html).not.toContain('data-room-party="r2"');
    expect(html).toContain("data-party-token");
  });

  it("sin sala del grupo no hay ficha del grupo", () => {
    const html = render(base());
    expect(html).not.toContain("data-room-party");
    expect(html).not.toContain("data-party-token");
  });

  it("una sala del grupo que no vino entre las reveladas no inventa nada", () => {
    expect(render(base({ partyRoomId: "fantasma" }))).not.toContain("data-party-token");
  });

  it("las fichas llevan iniciales y el color de su orden (tokenColor)", () => {
    const html = render(
      base({ tokens: [{ id: "t1", label: "Lyra del Bosque", col: 1, row: 0, colorIndex: 1 }] }),
    );
    expect(html).toContain(">LD<");
    expect(html).toContain('fill="var(--wiki-success)"');
    expect(tag(html, "g", "data-token-id")).toContain("translate(60 20)");
  });

  it("dos fichas en la misma casilla se apilan: no quedan una sobre la otra", () => {
    const html = render(
      base({
        tokens: [
          { id: "a", label: "Ana", col: 1, row: 0, colorIndex: 0 },
          { id: "b", label: "Beto", col: 1, row: 0, colorIndex: 1 },
        ],
      }),
    );
    const a = /data-token-id="a"[^>]*translate\(([^)]*)\)/.exec(html)?.[1];
    const b = /data-token-id="b"[^>]*translate\(([^)]*)\)/.exec(html)?.[1];
    expect(a).toBeDefined();
    expect(b).toBeDefined();
    expect(a).not.toBe(b);
  });
});

describe("PlayerGridView: pines y puertas", () => {
  it("un pin resuelto se ve atenuado y tachado; uno sin resolver, normal", () => {
    const html = render(
      base({
        pins: [
          { id: "p1", x: 1, y: 0, pinType: "loot", label: "Cofre", quantity: 2, resolved: true },
          { id: "p2", x: 2, y: 0, pinType: "enemy", label: "", quantity: null, resolved: false },
        ],
      }),
    );
    expect(html).toContain('data-pin-resolved="true"');
    expect(html).toContain('data-pin-resolved="false"');
    expect(html).toContain('data-pin-strike="p1"');
    expect(html).not.toContain('data-pin-strike="p2"');
    expect(tag(html, "g", 'opacity="0.45"')).not.toBe("");
    expect(html).toContain("Cofre");
  });

  it("un pin de tipo desconocido igual se dibuja (como objeto) y su texto se escapa", () => {
    const html = render(
      base({
        pins: [
          {
            id: "p1",
            x: 1,
            y: 0,
            pinType: "<b>",
            label: "<script>x</script>",
            quantity: null,
            resolved: false,
          },
        ],
      }),
    );
    expect(html).toContain('data-pin-id="p1"');
    expect(html).not.toContain("<script>");
    expect(html).toContain("&lt;script&gt;");
  });

  it("las puertas se ven cerradas, abiertas o con llave, cada una distinta", () => {
    const html = render(
      base({
        doors: [
          { id: "dc", x: 1, y: 1, side: "n", kind: "normal", open: false },
          { id: "do", x: 2, y: 1, side: "n", kind: "normal", open: true },
          { id: "dl", x: 1, y: 0, side: "w", kind: "locked", open: false },
        ],
      }),
    );
    const closed = tag(html, "line", 'data-door="dc"');
    const open = tag(html, "line", 'data-door="do"');
    const locked = tag(html, "line", 'data-door="dl"');
    expect(open).toContain('data-door-state="open"');
    expect(closed).not.toContain("data-door-state");
    expect(closed).toContain('stroke="var(--wiki-warning)"');
    expect(locked).toContain('stroke="var(--wiki-danger)"');
    expect(open).toContain('stroke="var(--wiki-success)"');
  });

  it("es solo para mirar: nada interactivo", () => {
    const html = render(
      base({
        partyRoomId: "r1",
        doors: [{ id: "dc", x: 1, y: 1, side: "n", kind: "normal", open: false }],
        pins: [
          { id: "p1", x: 1, y: 0, pinType: "loot", label: "", quantity: null, resolved: false },
        ],
      }),
    );
    expect(html).not.toContain("tabindex");
    expect(html).not.toContain('role="button"');
    expect(html).not.toContain("data-door-hit");
  });
});

describe("PlayerGridView: accesibilidad", () => {
  it("el plano lleva una etiqueta con el nombre de la mazmorra y del piso", () => {
    expect(render(base())).toContain(esDungeons.player.planLabel("Cripta", "Piso 1"));
  });
});
