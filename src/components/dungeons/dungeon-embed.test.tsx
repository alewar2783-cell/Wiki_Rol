import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { es } from "@/i18n/es";
import { esDungeons } from "@/i18n/dungeons";
import type { Floor, FloorContent, Pin, Room } from "@/lib/dungeons/types";
import { DungeonEmbedView } from "./dungeon-embed";

// Las acciones del servidor traen `server-only`; aquí solo se prueba la vista pura.
vi.mock("@/server/actions/dungeons", () => ({ loadDungeonEmbed: async () => null }));

const DUNGEON_ID = "11111111-1111-4111-8111-111111111111";

const floor: Floor = { id: "f1", name: "Piso 1", cols: 20, rows: 15, position: "a0" };
const room: Room = {
  id: "r1",
  x: 2,
  y: 3,
  w: 4,
  h: 3,
  name: "Salón del trono",
  roomType: "chamber",
  danger: "safe",
  light: "lit",
  lengthText: "",
  widthText: "",
  heightText: "",
  readAloud: "",
  description: "",
  gmNotes: "",
};
const stairs: Pin = {
  id: "p1",
  roomId: "r1",
  dx: 1,
  dy: 1,
  kind: "stairs",
  label: "",
  quantity: 1,
  notes: "",
  playerVisible: false,
  beast: null,
  trap: { target: null, checkDice: "", damageDice: "" },
  target: { kind: "floor", floorId: "f2", floorName: "Sótano" },
};
const content: FloorContent = { rooms: [room], doors: [], pins: [stairs] };
const ready = { status: "ready" as const, data: { name: "Cripta olvidada", floor, content } };

const render = (state: Parameters<typeof DungeonEmbedView>[0]["state"]) =>
  renderToStaticMarkup(
    <DungeonEmbedView state={state} worldSlug="eldoria" dungeonId={DUNGEON_ID} />,
  );

describe("DungeonEmbedView", () => {
  it("cargando: avisa y no dibuja el plano", () => {
    const html = render({ status: "loading" });
    expect(html).toContain(es.mentions.previewLoading);
    expect(html).not.toContain("<svg");
    expect(html).not.toContain(esDungeons.openDungeon);
  });

  it("no disponible: muestra «Mazmorra no disponible» y ningún plano ni enlace", () => {
    const html = render({ status: "unavailable" });
    expect(html).toContain("Mazmorra no disponible");
    expect(html).toContain(esDungeons.unavailable);
    // ni el plano (el único otro SVG es el ícono del aviso)
    expect(html).not.toContain("data-room-id");
    expect(html).not.toContain('role="group"');
    expect(html).not.toContain("<a ");
  });

  it("no disponible: no revela nada de la mazmorra (ni el nombre ni el id)", () => {
    const html = render({ status: "unavailable" });
    expect(html).not.toContain("Cripta olvidada");
    expect(html).not.toContain(DUNGEON_ID);
  });

  it("listo: dibuja el plano del primer piso, el nombre y el enlace «Abrir mazmorra»", () => {
    const html = render(ready);
    expect(html).toContain("<svg");
    expect(html).toContain("data-room-id");
    expect(html).toContain("Salón del trono");
    expect(html).toContain("Cripta olvidada");
    expect(html).toContain(esDungeons.openDungeon);
    expect(html).toContain(`href="/w/eldoria/mazmorras/${DUNGEON_ID}"`);
    expect(html).not.toContain(esDungeons.unavailable);
  });

  it("listo: el plano va en una caja de 360px de alto con scroll", () => {
    const html = render(ready);
    expect(html).toContain("height:360px");
    expect(html).toContain("overflow-auto");
  });

  it("listo: las escaleras no navegan dentro de la página (solo el enlace de abrir)", () => {
    const html = render(ready);
    expect(html).not.toContain("?piso=");
    expect(html.match(/<a /g)).toHaveLength(1);
  });
});
