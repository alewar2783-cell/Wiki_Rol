import { createRef } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { esDungeons } from "@/i18n/dungeons";
import type { PlayerDungeon } from "@/lib/dungeons/player-types";
import { PlayerLayoutView } from "./player-layout";

const data = (extra: Partial<PlayerDungeon> = {}): PlayerDungeon => ({
  dungeon: { id: "d1", name: "Cripta" },
  playthroughId: "pt1",
  floors: [
    { id: "f1", name: "Piso 1", cols: 4, rows: 2, position: "a0" },
    { id: "f2", name: "Sótano", cols: 4, rows: 2, position: "a1" },
  ],
  floorId: "f1",
  cols: 4,
  rows: 2,
  visible: "11110000",
  rooms: [
    {
      id: "r1",
      x: 0,
      y: 0,
      w: 4,
      h: 1,
      name: "Sala uno",
      roomType: "chamber",
      light: "lit",
      readAloud: "Un eco lejano",
    },
  ],
  doors: [],
  pins: [],
  tokens: [],
  partyRoomId: null,
  ...extra,
});

const render = (
  props: Partial<Parameters<typeof PlayerLayoutView>[0]> & { data?: PlayerDungeon | null } = {},
) =>
  renderToStaticMarkup(
    <PlayerLayoutView
      name="Cripta"
      data={data()}
      stale={false}
      pendingFloor={false}
      cell={32}
      fullscreen={{ supported: true, active: false, onToggle: () => {} }}
      onSelectFloor={() => {}}
      containerRef={createRef<HTMLDivElement>()}
      planRef={createRef<HTMLDivElement>()}
      {...props}
    />,
  );

describe("PlayerLayoutView", () => {
  it("muestra el nombre, el plano, el panel con el texto para leer y las pestañas de pisos", () => {
    const html = render();
    expect(html).toContain("Cripta");
    expect(html).toContain("data-visible-run");
    expect(html).toContain("Un eco lejano");
    expect(html).toContain(esDungeons.floorTabs);
    expect(html).toContain(esDungeons.player.fullscreen);
  });

  it("el plano usa el tamaño de casilla que se le da", () => {
    expect(render({ cell: 32 })).toContain('width="128"');
    expect(render({ cell: 50 })).toContain('width="200"');
  });

  it("sin conexión avisa y sigue mostrando lo último", () => {
    const html = render({ stale: true });
    expect(html).toContain(esDungeons.player.offline);
    expect(html).toContain("Sala uno");
    expect(render({ stale: false })).not.toContain(esDungeons.player.offline);
  });

  it("sin nada revelado (data nula, o sin casillas visibles) lo dice y no dibuja contenido", () => {
    const none = render({ data: null });
    expect(none).toContain(esDungeons.player.nothingYet);
    expect(none).not.toContain("data-visible-run");
    const dark = render({ data: data({ visible: "0".repeat(8), rooms: [] }) });
    expect(dark).toContain(esDungeons.player.nothingYet);
    expect(dark).not.toContain("data-room-id");
  });

  it("en pantalla completa: botón para salir, contenedor a pantalla entera y panel compacto", () => {
    const html = render({ fullscreen: { supported: true, active: true, onToggle: () => {} } });
    expect(html).toContain(esDungeons.player.exitFullscreen);
    expect(html).toContain('data-fullscreen="true"');
    expect(html).toContain("h-screen");
    expect(html).toContain('data-compact="true"');
  });

  it("fuera de pantalla completa el panel no es compacto y no hay scroll horizontal de página", () => {
    const html = render();
    expect(html).not.toContain("data-fullscreen");
    expect(html).not.toContain("data-compact");
    expect(html).toContain("min-w-0");
  });

  it("sin soporte de pantalla completa no hay botón", () => {
    const html = render({ fullscreen: { supported: false, active: false, onToggle: () => {} } });
    expect(html).not.toContain(esDungeons.player.fullscreen);
  });

  it("mientras llega otro piso lo indica", () => {
    expect(render({ pendingFloor: true })).toContain(esDungeons.player.loadingFloor);
    expect(render()).not.toContain(esDungeons.player.loadingFloor);
  });
});
