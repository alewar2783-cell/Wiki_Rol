import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { esDungeons } from "@/i18n/dungeons";
import type { Pin, Room } from "@/lib/dungeons/types";
import { RoomPinsView, RoomSheetView } from "./room-sheet";

const room: Room = {
  id: "r1",
  x: 0,
  y: 0,
  w: 3,
  h: 3,
  name: "Cripta",
  roomType: "boss",
  danger: "deadly",
  light: "dim",
  lengthText: "12 m",
  widthText: "",
  heightText: "",
  readAloud: "Un frío te recorre la espalda.",
  description: "Sala de piedra.",
  gmNotes: "El sarcófago es una trampa.",
};

const pin = (extra: Partial<Pin> = {}): Pin => ({
  id: "p1",
  roomId: "r1",
  dx: 0,
  dy: 0,
  kind: "enemy",
  label: "Esqueleto",
  quantity: 4,
  notes: "",
  playerVisible: false,
  beast: null,
  trap: { target: null, checkDice: "", damageDice: "" },
  target: { kind: "none" },
  ...extra,
});

const render = (pins: Pin[] = []) =>
  renderToStaticMarkup(<RoomSheetView room={room} pins={pins} worldSlug="eldoria" />);

describe("RoomSheetView", () => {
  it("muestra los campos fijos con sus etiquetas", () => {
    const html = render();
    expect(html).toContain(esDungeons.sheet.type);
    expect(html).toContain(esDungeons.roomTypes.boss);
    expect(html).toContain(esDungeons.dangers.deadly);
    expect(html).toContain(esDungeons.lights.dim);
    expect(html).toContain("12 m");
    // medidas sin completar: un guion
    expect(html).toContain(esDungeons.sheet.noValue);
  });

  it("muestra el texto para leer en voz alta, la descripción y las notas", () => {
    const html = render();
    expect(html).toContain(esDungeons.sheet.readAloud);
    expect(html).toContain("Un frío te recorre la espalda.");
    expect(html).toContain("Sala de piedra.");
    expect(html).toContain("El sarcófago es una trampa.");
  });

  it("agrupa los pines por tipo con el total", () => {
    const html = render([
      pin(),
      pin({ id: "p2", label: "Arquero", quantity: 2 }),
      pin({ id: "p3", kind: "loot", label: "Cofre", quantity: 1 }),
    ]);
    expect(html).toContain(esDungeons.pinKinds.enemy);
    expect(html).toContain(esDungeons.sheet.total(6));
    expect(html).toContain(esDungeons.pinKinds.loot);
    expect(html).toContain("Esqueleto");
    expect(html).toContain("Arquero");
    // el orden es el de PIN_KINDS: enemigos antes que loot
    expect(html.indexOf(esDungeons.pinKinds.enemy)).toBeLessThan(
      html.indexOf(esDungeons.pinKinds.loot),
    );
  });

  it("un pin con página es un enlace con data-mention-id", () => {
    const html = render([
      pin({
        kind: "npc",
        label: "",
        target: {
          kind: "page",
          pageId: "abcd1234-0000-4000-8000-00000000abcd",
          title: "Lyra",
          icon: null,
        },
      }),
    ]);
    expect(html).toMatch(/<a [^>]*data-mention-id="abcd1234-0000-4000-8000-00000000abcd"/);
    expect(html).toContain("/w/eldoria/p/lyra-0000abcd");
  });

  it("una escalera con destino enlaza a ?piso=<id>", () => {
    const html = render([
      pin({ kind: "stairs", target: { kind: "floor", floorId: "f2", floorName: "Piso 2" } }),
    ]);
    expect(html).toContain('href="?piso=f2"');
  });

  it("el texto del GM sale escapado", () => {
    const html = renderToStaticMarkup(
      <RoomSheetView
        room={{ ...room, gmNotes: "<script>alert(1)</script>" }}
        pins={[]}
        worldSlug="eldoria"
      />,
    );
    expect(html).not.toContain("<script>");
    expect(html).toContain("&lt;script&gt;");
  });
});

describe("RoomPinsView (modo edición)", () => {
  const noop = () => {};
  const view = (extra: Partial<Parameters<typeof RoomPinsView>[0]> = {}) =>
    renderToStaticMarkup(
      <RoomPinsView
        pins={[pin(), pin({ id: "p2", dx: null, dy: null, label: "Cofre", kind: "loot" })]}
        worldSlug="eldoria"
        {...extra}
      />,
    );

  it("en la ficha de solo lectura no hay botones de edición", () => {
    const html = view();
    expect(html).not.toContain("data-pin-edit");
    expect(html).not.toContain("data-pin-add-unplaced");
  });

  it("en edición cada pin trae su botón de editar y se puede agregar uno sin lugar fijo", () => {
    const html = view({ onEditPin: noop, onAddUnplaced: noop });
    expect(html).toContain('data-pin-edit="p1"');
    expect(html).toContain('data-pin-edit="p2"');
    expect(html).toContain("data-pin-add-unplaced");
    expect(html).toContain(esDungeons.pinsEdit.add);
    // los totales siguen saliendo
    expect(html).toContain(esDungeons.sheet.total(4));
  });

  it("sin pines igual se puede agregar uno", () => {
    const html = view({ pins: [], onEditPin: noop, onAddUnplaced: noop });
    expect(html).toContain(esDungeons.sheet.noPins);
    expect(html).toContain("data-pin-add-unplaced");
  });
  it("en edición los pines con destino no son enlaces (no navegan ni sacan de la pantalla)", () => {
    const pins = [
      pin({
        id: "pa",
        label: "",
        kind: "npc",
        target: { kind: "page", pageId: "pg1", title: "Lyra", icon: null },
      }),
      pin({
        id: "pb",
        label: "",
        kind: "stairs",
        target: { kind: "floor", floorId: "f2", floorName: "Piso 2" },
      }),
    ];
    const html = view({ pins, onEditPin: noop, onAddUnplaced: noop });
    expect(html).not.toContain("href=");
    expect(html).not.toContain("<a ");
    expect(html).toContain("Lyra");
    expect(html).toContain("Piso 2");
    // fuera de edición siguen siendo enlaces
    const readOnly = view({ pins });
    expect(readOnly).toContain('href="?piso=f2"');
    expect(readOnly).toContain("data-mention-id");
  });
});
