import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { es } from "@/i18n/es";
import type { Room } from "@/lib/dungeons/types";
import { PlayPanelView } from "./play-panel";
import { PlayToolsView, type PlayTool } from "./play-toolbar";

const noop = () => {};
const here: Room = {
  id: "r1",
  x: 0,
  y: 0,
  w: 2,
  h: 2,
  name: "Sala del trono",
  roomType: "boss",
  danger: "high",
  light: "dim",
  lengthText: "",
  widthText: "",
  heightText: "",
  readAloud: "",
  description: "",
  gmNotes: "",
};

const renderPanel = (extra: Partial<Parameters<typeof PlayPanelView>[0]> = {}) =>
  renderToStaticMarkup(
    <PlayPanelView
      playthroughName="Los Lobos"
      counts={{ rooms: 9, revealed: 3, pins: 7, resolved: 2 }}
      place={{ kind: "here", room: here }}
      canChange
      revealOnEnter
      revealToggle
      floorBusy={false}
      hideBusy={false}
      partyBusy={false}
      readFailed={false}
      onRevealOnEnter={noop}
      onRevealFloor={noop}
      onHideFloor={noop}
      onRemoveParty={noop}
      {...extra}
    />,
  );

const tag = (html: string, name: string, attr: string) =>
  new RegExp(`<${name}[^>]*${attr}[^>]*>`).exec(html)?.[0] ?? "";

describe("PlayPanelView", () => {
  it("sin partida en curso avisa y no ofrece nada más", () => {
    const html = renderPanel({ playthroughName: null });
    expect(html).toContain("data-direct-notice");
    expect(html).toContain("Elegí una partida en curso para dirigir");
    expect(html).not.toContain("data-direct-counts");
    expect(html).not.toContain("data-direct-reveal-floor");
    expect(html).not.toContain("data-reveal-on-enter");
  });

  it("muestra la partida y los contadores del piso", () => {
    const html = renderPanel();
    expect(html).toContain("Los Lobos");
    expect(html).toContain("Reveladas 3/9 · Pines resueltos 2/7");
    expect(html).toContain(es.dungeons.play.countsScope);
  });

  it("dice dónde está el grupo: en una sala, en otro piso o sin ubicar", () => {
    expect(renderPanel()).toContain("El grupo está en «Sala del trono».");
    expect(renderPanel({ place: { kind: "elsewhere" } })).toContain(
      es.dungeons.play.partyElsewhere,
    );
    expect(renderPanel({ place: { kind: "none" } })).toContain(es.dungeons.play.partyNowhere);
  });

  it("el nombre de la sala sale como texto, nunca como HTML", () => {
    const html = renderPanel({
      place: { kind: "here", room: { ...here, name: "<img src=x onerror=alert(1)>" } },
    });
    expect(html).not.toContain("<img");
    expect(html).toContain("&lt;img");
  });

  it("«Revelar al entrar» es un interruptor, marcado según el valor", () => {
    const on = tag(renderPanel({ revealOnEnter: true }), "input", "data-reveal-on-enter");
    expect(on).toContain('type="checkbox"');
    expect(on).toContain("checked");
    const off = tag(renderPanel({ revealOnEnter: false }), "input", "data-reveal-on-enter");
    expect(off).not.toContain("checked");
    expect(renderPanel()).toContain("Revelar al entrar");
  });

  it("tiene «Revelar piso», «Ocultar piso» y dice que afectan solo a las salas", () => {
    const html = renderPanel();
    expect(tag(html, "button", "data-direct-reveal-floor")).toContain('type="button"');
    expect(html).toContain("Revelar piso");
    expect(html).toContain("data-direct-hide-floor");
    expect(html).toContain("Ocultar piso");
    expect(html).toContain("solo a las salas");
    // no promete revelar las puertas: dice que conservan su propio estado
    expect(html).toContain("las puertas conservan su propio estado");
    expect(html).toContain("Ocultar piso» además devuelve las puertas");
    expect(html).not.toMatch(/y sus puertas|y las puertas|también las puertas/i);
  });

  it("«Ocultar piso» también espera a las puertas en vuelo; «Revelar piso» no", () => {
    const html = renderPanel({ hideBusy: true });
    expect(tag(html, "button", "data-direct-hide-floor")).toMatch(/\sdisabled[=\s>]/);
    expect(tag(html, "button", "data-direct-reveal-floor")).not.toMatch(/\sdisabled[=\s>]/);
  });

  it("«Quitar al grupo» solo se puede si el grupo está en una sala de este piso", () => {
    expect(tag(renderPanel(), "button", "data-direct-remove-party")).not.toMatch(
      /\sdisabled[=\s>]/,
    );
    expect(
      tag(renderPanel({ place: { kind: "none" } }), "button", "data-direct-remove-party"),
    ).toMatch(/\sdisabled[=\s>]/);
  });

  it("mientras trabaja desactiva los botones del grupo y del piso", () => {
    const floor = renderPanel({ floorBusy: true, hideBusy: true });
    expect(tag(floor, "button", "data-direct-reveal-floor")).toMatch(/\sdisabled[=\s>]/);
    expect(tag(floor, "button", "data-direct-hide-floor")).toMatch(/\sdisabled[=\s>]/);
    const party = renderPanel({ partyBusy: true });
    expect(tag(party, "button", "data-direct-remove-party")).toMatch(/\sdisabled[=\s>]/);
    expect(tag(party, "input", "data-reveal-on-enter")).toMatch(/\sdisabled[=\s>]/);
  });

  it("el interruptor «Revelar al entrar» solo se muestra con la herramienta Grupo (con Jugadores va en su panel)", () => {
    const html = renderPanel({ revealToggle: false });
    expect(html).not.toContain("data-reveal-on-enter");
    expect(html).toContain("data-direct-remove-party");
  });

  it("sin permiso para cambiar (pantalla chica) solo se ve el estado", () => {
    const html = renderPanel({ canChange: false });
    expect(html).toContain("data-direct-counts");
    expect(html).toContain(es.dungeons.play.desktopOnly);
    expect(html).not.toContain("data-direct-reveal-floor");
    expect(html).not.toContain("data-direct-hide-floor");
    expect(html).not.toContain("data-reveal-on-enter");
    expect(html).not.toContain("data-direct-remove-party");
  });

  it("si falló la lectura del estado lo avisa", () => {
    expect(renderPanel({ readFailed: true })).toContain(es.dungeons.play.errors.readFailed);
    expect(renderPanel()).not.toContain(es.dungeons.play.errors.readFailed);
  });
});

describe("PlayToolsView", () => {
  const renderTools = (tool: PlayTool = "reveal") =>
    renderToStaticMarkup(<PlayToolsView tool={tool} onTool={noop} />);

  it("ofrece las seis herramientas como botones", () => {
    const html = renderTools();
    for (const tool of ["reveal", "paint", "door", "pin", "players", "party"]) {
      expect(tag(html, "button", `data-direct-tool="${tool}"`)).toContain('type="button"');
    }
    expect(html).toContain('role="toolbar"');
    expect(html).toContain(es.dungeons.play.toolsLabel);
  });

  it("marca la herramienta elegida y muestra su ayuda", () => {
    expect(tag(renderTools("door"), "button", 'data-direct-tool="door"')).toContain(
      'aria-pressed="true"',
    );
    expect(tag(renderTools("door"), "button", 'data-direct-tool="reveal"')).toContain(
      'aria-pressed="false"',
    );
    expect(renderTools("paint")).toContain(es.dungeons.play.toolHints.paint);
    expect(renderTools("pin")).toContain(es.dungeons.play.toolHints.pin);
    expect(renderTools("players")).toContain(es.dungeons.play.toolHints.players);
    expect(renderTools("party")).toContain(es.dungeons.play.toolHints.party);
  });
});
