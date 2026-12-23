import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { esDungeons } from "@/i18n/dungeons";
import type { PlayState } from "@/lib/dungeons/play-types";
import { EMPTY_PLAY_STATE } from "@/lib/dungeons/play-view";
import type { Door, Pin, Room } from "@/lib/dungeons/types";
import { RoomPlayView } from "./room-play";

const noop = () => {};

const room: Room = {
  id: "r1",
  x: 0,
  y: 0,
  w: 2,
  h: 2,
  name: "Cripta",
  roomType: "chamber",
  danger: "low",
  light: "dim",
  lengthText: "",
  widthText: "",
  heightText: "",
  readAloud: "",
  description: "",
  gmNotes: "",
};

const secretDoor: Door = { id: "d1", x: 0, y: 2, side: "n", kind: "secret" };

const pin: Pin = {
  id: "p1",
  roomId: "r1",
  dx: 0,
  dy: 0,
  kind: "trap",
  label: "Foso",
  quantity: 1,
  notes: "",
  playerVisible: false,
  beast: null,
  trap: { target: null, checkDice: "", damageDice: "" },
  target: { kind: "none" },
};

const stateWith = (extra: Partial<PlayState> = {}): PlayState => ({
  ...EMPTY_PLAY_STATE,
  ...extra,
});

const renderRoom = (extra: Partial<Parameters<typeof RoomPlayView>[0]> = {}) =>
  renderToStaticMarkup(
    <RoomPlayView
      room={room}
      doors={[]}
      pins={[]}
      state={stateWith()}
      revealOnEnter
      busy={false}
      onToggleRoom={noop}
      onBringParty={noop}
      onRevealOnEnter={noop}
      onDoor={noop}
      onPin={noop}
      onRevealPin={noop}
      {...extra}
    />,
  );

const tag = (html: string, name: string, attr: string) =>
  new RegExp(`<${name}[^>]*${attr}[^>]*>`).exec(html)?.[0] ?? "";

describe("RoomPlayView", () => {
  it("el botón de mostrar u ocultar cambia según el estado de la sala", () => {
    const revealButton = (html: string) =>
      /<button[^>]*data-room-play-reveal[^>]*>[\s\S]*?<\/button>/.exec(html)?.[0] ?? "";
    expect(revealButton(renderRoom())).toContain(esDungeons.play.room.reveal);
    expect(revealButton(renderRoom())).not.toContain(esDungeons.play.room.hide);

    const revealed = renderRoom({
      state: stateWith({ rooms: { r1: { revealed: true, visited: false } } }),
    });
    expect(revealButton(revealed)).toContain(esDungeons.play.room.hide);
    expect(revealButton(revealed)).not.toContain(esDungeons.play.room.reveal);
  });

  it("el botón del grupo está deshabilitado si el grupo ya está en la sala", () => {
    expect(tag(renderRoom(), "button", "data-room-play-party")).not.toMatch(/\sdisabled[=\s>]/);
    const here = renderRoom({ state: stateWith({ party: { roomId: "r1" } }) });
    expect(tag(here, "button", "data-room-play-party")).toMatch(/\sdisabled[=\s>]/);
  });

  it("una puerta secreta oculta dice «Mostrar»", () => {
    const html = renderRoom({ doors: [{ door: secretDoor, to: "s", room: null }] });
    expect(html).toContain('data-room-play-door="d1"');
    expect(html).toContain("Mostrar");
  });

  it("un pin resuelto tiene aria-pressed true y uno sin resolver false", () => {
    const pending = renderRoom({ pins: [pin] });
    expect(tag(pending, "button", 'data-room-play-pin="p1"')).toContain('aria-pressed="false"');

    const resolved = renderRoom({
      pins: [pin],
      state: stateWith({ pins: { p1: { resolved: true } } }),
    });
    expect(tag(resolved, "button", 'data-room-play-pin="p1"')).toContain('aria-pressed="true"');
  });
});
