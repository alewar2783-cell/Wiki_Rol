import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { esDungeons } from "@/i18n/dungeons";
import type { Door, Floor, FloorContent, Pin, Room } from "@/lib/dungeons/types";
import { DungeonGridView, groupPinsByRoom } from "./dungeon-grid";

const floor: Floor = { id: "f1", name: "Piso 1", cols: 20, rows: 15, position: "a0" };

const room = (extra: Partial<Room> = {}): Room => ({
  id: "r1",
  x: 2,
  y: 3,
  w: 4,
  h: 3,
  name: "Salón",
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

const pin = (extra: Partial<Pin> = {}): Pin => ({
  id: "p1",
  roomId: "r1",
  dx: 1,
  dy: 2,
  kind: "enemy",
  label: "Orco",
  quantity: 3,
  notes: "",
  playerVisible: false,
  beast: null,
  trap: { target: null, checkDice: "", damageDice: "" },
  target: { kind: "none" },
  ...extra,
});

const render = (content: Partial<FloorContent>, cell = 28, selectedRoomId: string | null = null) =>
  renderToStaticMarkup(
    <DungeonGridView
      floor={floor}
      content={{ rooms: [], doors: [], pins: [], ...content }}
      cell={cell}
      selectedRoomId={selectedRoomId}
    />,
  );

describe("groupPinsByRoom", () => {
  it("agrupa por sala y conserva el orden de aparición", () => {
    const a = pin({ id: "a", roomId: "r1" });
    const b = pin({ id: "b", roomId: "r2" });
    const c = pin({ id: "c", roomId: "r1" });
    const groups = groupPinsByRoom([a, b, c]);
    expect([...groups.keys()]).toEqual(["r1", "r2"]);
    expect(groups.get("r1")).toEqual([a, c]);
    expect(groups.get("r2")).toEqual([b]);
  });

  it("sin pines devuelve un mapa vacío", () => {
    expect(groupPinsByRoom([]).size).toBe(0);
  });
});

describe("DungeonGridView", () => {
  it("dibuja un rect data-room-id por sala con ancho w * cell", () => {
    const html = render({ rooms: [room(), room({ id: "r2", x: 10, w: 2 })] }, 30);
    expect(html).toMatch(/<rect[^>]*data-room-id="r1"[^>]*width="120"/);
    expect(html).toMatch(/<rect[^>]*data-room-id="r2"[^>]*width="60"/);
  });

  it("pinta de peligro con los tokens del tema, nunca con hex", () => {
    const html = render({
      rooms: [
        room({ id: "safe", danger: "safe" }),
        room({ id: "deadly", danger: "deadly", x: 10 }),
      ],
    });
    const fill = (id: string) =>
      new RegExp(`<rect[^>]*data-room-id="${id}"[^>]*fill="([^"]*)"`).exec(html)?.[1] ?? "";
    expect(fill("deadly")).toContain("var(--wiki-danger)");
    expect(fill("safe")).toContain("var(--wiki-panel-bg)");
    expect(html).not.toMatch(/#[0-9a-fA-F]{3,6}\b/);
  });

  it("escapa el nombre de la sala (texto, nunca HTML)", () => {
    const html = render({ rooms: [room({ name: "<img src=x onerror=alert(1)>" })] });
    expect(html).not.toContain("<img");
    expect(html).toContain("&lt;img src=x onerror=alert(1)&gt;");
  });

  it("un nombre vacío usa el nombre por defecto", () => {
    expect(render({ rooms: [room({ name: "" })] })).toContain(esDungeons.defaultRoomName);
  });

  it("una puerta secreta lleva stroke-dasharray; una normal no", () => {
    const door = (id: string, kind: Door["kind"]): Door => ({ id, x: 4, y: 3, side: "n", kind });
    const secret = render({ rooms: [room()], doors: [door("d1", "secret")] });
    expect(secret).toMatch(/<line[^>]*data-door="d1"[^>]*stroke-dasharray/);
    const normal = render({ rooms: [room()], doors: [door("d2", "normal")] });
    expect(normal).toMatch(/<line[^>]*data-door="d2"/);
    expect(normal).not.toMatch(/<line[^>]*data-door="d2"[^>]*stroke-dasharray/);
  });

  it("un pin con posición se dibuja en el centro de su casilla", () => {
    // sala en x=2, y=3; dx=1, dy=2, cell=28 → (2+1+0.5)*28 = 98 ; (3+2+0.5)*28 = 154
    const html = render({ rooms: [room()], pins: [pin()] });
    expect(html).toMatch(/data-pin-id="p1"[^>]*cx="98"[^>]*cy="154"/);
  });

  it("un pin sin posición no se dibuja pero cuenta en el resumen", () => {
    const html = render({
      rooms: [room()],
      pins: [pin({ id: "p2", dx: null, dy: null, quantity: 7 })],
    });
    expect(html).not.toContain('data-pin-id="p2"');
    expect(html).toContain(">7<");
  });

  it("una escalera con destino enlaza a ?piso=<id>", () => {
    const html = render({
      rooms: [room()],
      pins: [
        pin({ kind: "stairs", target: { kind: "floor", floorId: "f2", floorName: "Piso 2" } }),
      ],
    });
    expect(html).toContain('href="?piso=f2"');
  });

  it("marca la sala seleccionada", () => {
    const html = render({ rooms: [room()] }, 28, "r1");
    expect(html).toMatch(/<rect[^>]*data-room-id="r1"[^>]*data-selected="true"/);
  });

  it("dibuja el rectángulo fantasma, rojo si no es válido", () => {
    const view = (valid: boolean) =>
      renderToStaticMarkup(
        <DungeonGridView
          floor={floor}
          content={{ rooms: [], doors: [], pins: [] }}
          cell={28}
          selectedRoomId={null}
          ghost={{ rect: { x: 1, y: 2, w: 3, h: 2 }, valid }}
        />,
      );
    expect(view(true)).toMatch(/<rect[^>]*data-ghost="valid"[^>]*x="28"[^>]*y="56"[^>]*width="84"/);
    const invalid = view(false);
    expect(invalid).toContain('data-ghost="invalid"');
    expect(invalid).toContain("var(--wiki-danger)");
  });

  it("pone la manija de tamaño solo en la sala elegida y si se pide", () => {
    const view = (resizeHandle: boolean) =>
      renderToStaticMarkup(
        <DungeonGridView
          floor={floor}
          content={{ rooms: [room()], doors: [], pins: [] }}
          cell={28}
          selectedRoomId="r1"
          resizeHandle={resizeHandle}
        />,
      );
    expect(view(false)).not.toContain("data-resize-handle");
    expect(view(true)).toContain("data-resize-handle");
  });

  describe("modo edición", () => {
    const stairs = pin({
      kind: "stairs",
      target: { kind: "floor", floorId: "f2", floorName: "Piso 2" },
    });
    const door: Door = { id: "d1", x: 4, y: 3, side: "n", kind: "normal" };
    const view = (extra: Partial<Parameters<typeof DungeonGridView>[0]>) =>
      renderToStaticMarkup(
        <DungeonGridView
          floor={floor}
          content={{ rooms: [room()], doors: [door], pins: [stairs] }}
          cell={28}
          selectedRoomId={null}
          {...extra}
        />,
      );

    it("las escaleras no enlazan (no navegan) y el pin se puede enfocar", () => {
      const html = view({ editing: true });
      expect(html).not.toContain("href=");
      expect(html).not.toContain("<a ");
      expect(html).toMatch(/<g[^>]*data-pin-hit="p1"[^>]*role="button"[^>]*tabindex="0"/);
    });

    it("fuera de edición el pin sigue enlazando y no es un botón", () => {
      const html = view({});
      expect(html).toContain('href="?piso=f2"');
      expect(html).not.toContain("data-pin-hit");
    });

    it("cada puerta tiene una zona de toque más ancha que su trazo, solo en edición", () => {
      const html = view({ editing: true });
      expect(html).toMatch(/<line[^>]*data-door-hit="d1"[^>]*stroke="transparent"/);
      const hit = /<line[^>]*data-door-hit="d1"[^>]*stroke-width="([\d.]+)"/.exec(html)?.[1];
      const mark = /<line[^>]*data-door="d1"[^>]*stroke-width="([\d.]+)"/.exec(html)?.[1];
      expect(Number(hit)).toBeGreaterThan(Number(mark));
      expect(view({})).not.toContain("data-door-hit");
    });

    it("resalta el borde bajo el puntero y marca la puerta elegida", () => {
      expect(view({ editing: true })).not.toContain("data-door-highlight");
      const html = view({
        editing: true,
        edgeHighlight: { x: 3, y: 1, side: "w" },
        selectedDoorId: "d1",
      });
      // borde vertical entre (2,1) y (3,1): x = 3 * 28 = 84, de y = 28 a 56
      expect(html).toMatch(
        /<line[^>]*data-door-highlight=""[^>]*x1="84"[^>]*y1="28"[^>]*x2="84"[^>]*y2="56"/,
      );
      expect(html).toContain('data-door-selected="true"');
    });
  });
});
