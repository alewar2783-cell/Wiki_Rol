import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { PlayState } from "@/lib/dungeons/play-types";
import type { Door, Floor, FloorContent, Pin, Room } from "@/lib/dungeons/types";
import { DungeonGridView } from "./dungeon-grid";

// El plano con el estado de la partida encima (pantalla «Dirigir»): salas reveladas/ocultas/visitadas,
// puertas, pines resueltos y la ficha del grupo. Sin la prop `play` el plano se ve como siempre.

const floor: Floor = { id: "f1", name: "Piso 1", cols: 20, rows: 15, position: "a0" };

const room = (id: string, x: number, extra: Partial<Room> = {}): Room => ({
  id,
  x,
  y: 3,
  w: 4,
  h: 3,
  name: id,
  roomType: "chamber",
  danger: "safe",
  light: "lit",
  lengthText: "",
  widthText: "",
  heightText: "",
  readAloud: "",
  description: "",
  gmNotes: "",
  ...extra,
});

const pin = (id: string, extra: Partial<Pin> = {}): Pin => ({
  id,
  roomId: "r1",
  dx: 1,
  dy: 1,
  kind: "enemy",
  label: "Orco",
  quantity: 1,
  notes: "",
  playerVisible: false,
  beast: null,
  trap: { target: null, checkDice: "", damageDice: "" },
  target: { kind: "none" },
  ...extra,
});

const door = (id: string, kind: Door["kind"], x = 6): Door => ({ id, x, y: 3, side: "n", kind });

const state = (extra: Partial<PlayState> = {}): PlayState => ({
  rooms: {},
  doors: {},
  pins: {},
  party: null,
  fog: {},
  tokens: {},
  ...extra,
});

const content: FloorContent = {
  rooms: [room("r1", 2), room("r2", 10)],
  doors: [],
  pins: [],
};

const render = (
  extra: Partial<Parameters<typeof DungeonGridView>[0]> = {},
  body: Partial<FloorContent> = {},
) =>
  renderToStaticMarkup(
    <DungeonGridView
      floor={floor}
      content={{ ...content, ...body }}
      cell={28}
      selectedRoomId={null}
      {...extra}
    />,
  );

const tag = (html: string, name: string, attr: string) =>
  new RegExp(`<${name}[^>]*${attr}[^>]*>`).exec(html)?.[0] ?? "";

describe("DungeonGridView sin estado de partida", () => {
  it("no dibuja nada del estado: ni marcas, ni trama, ni ficha", () => {
    const html = render({}, { doors: [door("d1", "secret")], pins: [pin("p1")] });
    for (const mark of [
      "data-room-revealed",
      "data-room-hidden",
      "data-room-visited",
      "data-door-state",
      "data-pin-resolved",
      "data-party-token",
      "dungeon-hidden-hatch",
    ]) {
      expect(html).not.toContain(mark);
    }
  });
});

describe("DungeonGridView con el estado de la partida", () => {
  it("cada sala dice si está revelada (data-room-revealed true|false)", () => {
    const html = render({
      play: state({ rooms: { r1: { revealed: true, visited: false } } }),
    });
    expect(tag(html, "rect", 'data-room-id="r1"')).toContain('data-room-revealed="true"');
    expect(tag(html, "rect", 'data-room-id="r2"')).toContain('data-room-revealed="false"');
  });

  it("la revelada se marca con un borde más fuerte; la oculta, con una trama tenue", () => {
    const html = render({ play: state({ rooms: { r1: { revealed: true, visited: false } } }) });
    expect(tag(html, "rect", 'data-room-outline="r1"')).toContain("var(--wiki-success)");
    expect(html).not.toContain('data-room-outline="r2"');
    expect(html).toContain('data-room-hidden="r2"');
    expect(html).not.toContain('data-room-hidden="r1"');
    // la trama es un <pattern> con tokens del tema
    expect(html).toMatch(/<pattern[^>]*id="dungeon-hidden-hatch"/);
    expect(tag(html, "rect", 'data-room-hidden="r2"')).toContain(
      'fill="url(#dungeon-hidden-hatch)"',
    );
  });

  it("las marcas del estado no capturan el puntero (los toques llegan a la sala)", () => {
    const html = render({ play: state() });
    expect(tag(html, "rect", 'data-room-hidden="r1"')).toContain('pointer-events="none"');
  });

  it("solo usa tokens del tema, nunca colores fijos", () => {
    const html = render(
      {
        play: state({
          rooms: { r1: { revealed: true, visited: true } },
          doors: { d1: "open" },
          pins: { p1: { resolved: true } },
          party: { roomId: "r1" },
        }),
      },
      { doors: [door("d1", "normal")], pins: [pin("p1")] },
    );
    // los colores van en fill, stroke y color: ninguno es un hex ni un rgb() fijo
    const colors = [...html.matchAll(/\b(?:fill|stroke|color)="([^"]*)"/g)].map(
      (match) => match[1],
    );
    expect(colors.length).toBeGreaterThan(0);
    for (const color of colors) expect(color).not.toMatch(/#[0-9a-fA-F]{3,8}|rgba?\(|hsla?\(/);
  });

  it("una sala visitada lleva su marca", () => {
    const html = render({
      play: state({
        rooms: {
          r1: { revealed: false, visited: true },
          r2: { revealed: true, visited: false },
        },
      }),
    });
    expect(html).toContain('data-room-visited="r1"');
    expect(html).not.toContain('data-room-visited="r2"');
  });

  it("la puerta abierta tiene otro trazo que la cerrada", () => {
    const html = render(
      { play: state({ doors: { open: "open" } }) },
      { doors: [door("closed", "normal", 5), door("open", "normal", 7)] },
    );
    const closed = tag(html, "line", 'data-door="closed"');
    const open = tag(html, "line", 'data-door="open"');
    expect(closed).toContain('data-door-state="closed"');
    expect(open).toContain('data-door-state="open"');
    const stroke = (line: string) => /stroke="([^"]*)"/.exec(line)?.[1];
    const width = (line: string) => Number(/stroke-width="([\d.]+)"/.exec(line)?.[1]);
    expect(stroke(open)).not.toBe(stroke(closed));
    expect(width(open)).toBeLessThan(width(closed));
  });

  it("la secreta sin revelar se ve apagada; revelada, con otro color", () => {
    const hidden = render({ play: state() }, { doors: [door("s", "secret")] });
    const revealed = render(
      { play: state({ doors: { s: "revealed" } }) },
      { doors: [door("s", "secret")] },
    );
    expect(tag(hidden, "line", 'data-door="s"')).toContain('data-door-state="hidden"');
    expect(tag(hidden, "line", 'data-door="s"')).toContain("opacity=");
    expect(tag(revealed, "line", 'data-door="s"')).toContain('data-door-state="revealed"');
    expect(tag(revealed, "line", 'data-door="s"')).not.toContain("opacity=");
  });

  it("un pin resuelto se atenúa y se tacha; uno sin resolver, no", () => {
    const html = render(
      { play: state({ pins: { p1: { resolved: true } }, rooms: {} }) },
      { pins: [pin("p1"), pin("p2", { dx: 2 })] },
    );
    expect(tag(html, "circle", 'data-pin-id="p1"')).toContain('data-pin-resolved="true"');
    expect(tag(html, "circle", 'data-pin-id="p2"')).toContain('data-pin-resolved="false"');
    expect(html).toContain('data-pin-strike="p1"');
    expect(html).not.toContain('data-pin-strike="p2"');
  });

  it("la ficha del grupo se dibuja en el centro de su sala", () => {
    // sala r2: x=10, w=4, y=3, h=3, cell=28 → centro (12*28, 4.5*28) = (336, 126)
    const html = render({ play: state({ party: { roomId: "r2" } }) });
    expect(html).toContain("data-party-token");
    expect(html).toMatch(/data-party-token[^>]*transform="translate\(336 126\)"/);
  });

  it("sin grupo, sin sala o con el grupo en otro piso no hay ficha", () => {
    expect(render({ play: state() })).not.toContain("data-party-token");
    expect(render({ play: state({ party: { roomId: null } }) })).not.toContain("data-party-token");
    expect(render({ play: state({ party: { roomId: "de-otro-piso" } }) })).not.toContain(
      "data-party-token",
    );
  });

  it("mientras se arrastra, la ficha sigue al puntero", () => {
    const html = render({
      play: state({ party: { roomId: "r2" } }),
      partyAt: { x: 100, y: 50 },
    });
    expect(html).toMatch(/data-party-token[^>]*transform="translate\(100 50\)"/);
  });

  it("la ficha solo se puede arrastrar si hay un manejador", () => {
    const base = { play: state({ party: { roomId: "r1" } }) };
    const still = tag(render(base), "g", "data-party-token");
    expect(still).toContain('pointer-events="none"');
    expect(still).not.toContain("data-party-draggable");
    const drag = tag(render({ ...base, onPartyPointerDown: () => {} }), "g", "data-party-token");
    expect(drag).toContain("data-party-draggable");
    expect(drag).not.toContain('pointer-events="none"');
  });
});

describe("DungeonGridView con herramientas de Dirigir", () => {
  const stairs = pin("p1", {
    kind: "stairs",
    target: { kind: "floor", floorId: "f2", floorName: "Piso 2" },
  });

  it("con onPinClick el pin es un botón que no navega, aunque sea una escalera", () => {
    const html = render({ onPinClick: () => {}, stairLinks: false }, { pins: [stairs] });
    expect(html).not.toContain("<a ");
    expect(html).toMatch(/<g[^>]*data-pin-hit="p1"[^>]*role="button"[^>]*tabindex="0"/);
  });

  it("con onDoorClick cada puerta tiene su zona de toque", () => {
    const html = render({ onDoorClick: () => {} }, { doors: [door("d1", "normal")] });
    expect(html).toMatch(/<line[^>]*data-door-hit="d1"[^>]*role="button"/);
    expect(render({}, { doors: [door("d1", "normal")] })).not.toContain("data-door-hit");
  });

  it("con onRoomClick la sala es un botón (Dirigir lo usa para revelar o mover al grupo)", () => {
    const html = render({ onRoomClick: () => {}, play: state() });
    expect(tag(html, "rect", 'data-room-id="r1"')).toContain('role="button"');
  });

  it("las salas dicen su estado y, si el toque las alterna, son botones presionables", () => {
    const html = render({
      play: state({ rooms: { r1: { revealed: true, visited: false } } }),
      onRoomClick: () => {},
      roomToggle: true,
    });
    const r1 = tag(html, "rect", 'data-room-id="r1"');
    const r2 = tag(html, "rect", 'data-room-id="r2"');
    expect(r1).toContain('aria-pressed="true"');
    expect(r2).toContain('aria-pressed="false"');
    expect(r1).toContain("revelada");
    expect(r2).toContain("oculta");
    // sin alternar (herramienta Grupo) el estado se anuncia pero la sala no es un interruptor
    const group = render({ play: state(), onRoomClick: () => {} });
    expect(tag(group, "rect", 'data-room-id="r1"')).not.toContain("aria-pressed");
    expect(tag(group, "rect", 'data-room-id="r1"')).toContain("oculta");
  });

  it("un pin resuelto se anuncia «resuelto» y el pin es un interruptor", () => {
    const html = render(
      { play: state({ pins: { p1: { resolved: true } } }), onPinClick: () => {} },
      { pins: [pin("p1"), pin("p2", { dx: 2 })] },
    );
    const p1 = tag(html, "g", 'data-pin-hit="p1"');
    const p2 = tag(html, "g", 'data-pin-hit="p2"');
    expect(p1).toContain('aria-pressed="true"');
    expect(p1).toContain("resuelto");
    expect(p2).toContain('aria-pressed="false"');
    expect(p2).not.toContain("resuelto");
  });

  it("la zona de toque de una puerta dice su estado", () => {
    const html = render(
      { onDoorClick: () => {}, play: state({ doors: { d1: "open" } }) },
      { doors: [door("d1", "normal")] },
    );
    expect(tag(html, "line", 'data-door-hit="d1"')).toContain("abierta");
  });

  it("la ficha arrastrable es un botón con nombre; la quieta, una imagen con nombre", () => {
    const base = { play: state({ party: { roomId: "r1" } }) };
    const drag = tag(render({ ...base, onPartyPointerDown: () => {} }), "g", "data-party-token");
    expect(drag).toContain('role="button"');
    expect(drag).toContain('tabindex="0"');
    expect(drag).toContain("aria-label=");
    const still = tag(render(base), "g", "data-party-token");
    expect(still).toContain('role="img"');
    expect(still).toContain("aria-label=");
  });

  it("las escaleras siguen enlazando salvo con la herramienta Pin", () => {
    const stairs = pin("p1", {
      kind: "stairs",
      target: { kind: "floor", floorId: "f2", floorName: "Piso 2" },
    });
    expect(render({ play: state() }, { pins: [stairs] })).toContain('href="?piso=f2"');
    expect(render({ play: state(), onPinClick: () => {} }, { pins: [stairs] })).not.toContain(
      "href=",
    );
  });
});

describe("DungeonGridView con la niebla pintada (fog)", () => {
  // piso 20x15; r1 = x 2..5, y 3..5; r2 = x 10..13, y 3..5
  const cellsWith = (marks: Record<string, "1" | "2">) => {
    const cells = new Array<string>(20 * 15).fill("0");
    for (const [key, symbol] of Object.entries(marks)) {
      const [col = 0, row = 0] = key.split(",").map(Number);
      cells[row * 20 + col] = symbol;
    }
    return cells.join("");
  };

  it("sin la prop fog el rayado sigue siendo el de cada sala oculta y no hay capa", () => {
    const html = render({ play: state({ rooms: { r1: { revealed: true, visited: false } } }) });
    expect(html).toContain('data-room-hidden="r2"');
    expect(html).not.toContain("data-fog-layer");
  });

  it("con fog la trama sale de las casillas que los jugadores no ven, no de la sala entera", () => {
    const html = render({
      play: state({ rooms: { r1: { revealed: true, visited: false } } }),
      fog: { cells: null },
    });
    expect(html).toContain("data-fog-layer");
    // ya no hay un rayado por sala oculta
    expect(html).not.toContain("data-room-hidden");
    // la sala revelada no se raya: la fila 3 se corta alrededor de ella (casillas 2..5)
    expect(html).toContain('data-fog-hidden="0,3,2"');
    expect(html).toContain('data-fog-hidden="6,3,14"');
    // pero la oculta sí: sus casillas (10..13) quedan dentro de una tira de la fila 3
    expect(html).not.toContain('data-fog-hidden="2,3');
  });

  it("una casilla mostrada con el pincel dentro de una sala oculta no se raya y lleva borde", () => {
    const html = render({
      play: state(),
      fog: { cells: cellsWith({ "10,3": "1" }) },
    });
    // la tira de la fila 3 queda partida en 0..9 y 11..19
    expect(html).toContain('data-fog-hidden="0,3,10"');
    expect(html).toContain('data-fog-hidden="11,3,9"');
    expect(html).toContain('data-fog-brush="show"');
  });

  it("una casilla tapada dentro de una sala revelada se raya y lleva borde punteado", () => {
    const html = render({
      play: state({ rooms: { r1: { revealed: true, visited: false } } }),
      fog: { cells: cellsWith({ "3,4": "2" }) },
    });
    expect(html).toContain('data-fog-hidden="3,4,1"');
    expect(html).toContain('data-fog-brush="hide"');
  });

  it("la capa no captura el puntero: los toques siguen llegando a la sala", () => {
    const html = render({ play: state(), fog: { cells: null } });
    expect(tag(html, "g", "data-fog-layer")).toContain('pointer-events="none"');
  });

  it("sin la prop play, fog no hace nada (el editor y el bloque embebido no cambian)", () => {
    expect(render({ fog: { cells: null } })).not.toContain("data-fog-layer");
  });

  it("la vista previa del rectángulo llega a la capa", () => {
    const html = render({
      play: state(),
      fog: { cells: null, previewRect: { x: 1, y: 1, w: 3, h: 2 } },
    });
    expect(html).toContain("data-fog-preview");
  });
});

describe("DungeonGridView con fichas de jugadores", () => {
  const layer = {
    items: [{ id: "t1", participationId: "p1", label: "Lyra", floorId: "f1", col: 3, row: 4 }],
    colors: { p1: "red" },
    offsets: { t1: { dx: 0, dy: 0 } },
  };

  it("dibuja las fichas del piso solo con el estado de la partida", () => {
    expect(render({ play: state(), tokens: layer })).toContain('data-token-id="t1"');
    expect(render({ tokens: layer })).not.toContain("data-token");
  });

  it("la ficha del grupo y las de jugadores conviven", () => {
    const html = render({ play: state({ party: { roomId: "r1" } }), tokens: layer });
    expect(html).toContain("data-party-token");
    expect(html).toContain("data-token-layer");
  });
});
