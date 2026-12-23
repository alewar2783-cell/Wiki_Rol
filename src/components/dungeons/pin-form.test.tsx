import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { es } from "@/i18n/es";
import { draftOfPin, emptyDraft, type PinDraft } from "@/lib/dungeons/pin-draft";
import { PIN_KINDS, type Pin } from "@/lib/dungeons/types";
import { PinFormView } from "./pin-form";

vi.mock("@/server/actions/search", () => ({ searchWorld: vi.fn(async () => []) }));
vi.mock("@/server/actions/dungeon-fight", () => ({
  loadBeastShelf: vi.fn(async () => ({ ok: false })),
}));

const noop = () => {};
const floors = [
  { id: "f2", name: "Sótano" },
  { id: "f3", name: "Torre" },
];

const render = (pin: PinDraft, extra: Partial<Parameters<typeof PinFormView>[0]> = {}) =>
  renderToStaticMarkup(
    <PinFormView
      pin={pin}
      floors={floors}
      worldSlug="eldoria"
      isNew
      pending={false}
      onChange={noop}
      onSubmit={noop}
      onDelete={noop}
      onCancel={noop}
      {...extra}
    />,
  );

const existing: Pin = {
  id: "p1",
  roomId: "r1",
  dx: 1,
  dy: 2,
  kind: "enemy",
  label: "Orco jefe",
  quantity: 3,
  notes: "Duerme hasta el segundo turno.",
  playerVisible: true,
  beast: null,
  trap: { target: null, checkDice: "", damageDice: "" },
  target: { kind: "page", pageId: "pg1", title: "Clan del Colmillo", icon: null },
};

describe("PinFormView", () => {
  it("muestra los 8 tipos de pin", () => {
    const html = render(emptyDraft());
    expect(html).toContain("data-pin-form");
    expect(html).toContain("data-pin-kind");
    expect(PIN_KINDS).toHaveLength(8);
    for (const kind of PIN_KINDS) {
      expect(html).toContain(`value="${kind}"`);
      expect(html).toContain(es.dungeons.pinKinds[kind]);
    }
  });

  it("«Piso destino» solo aparece con una escalera", () => {
    expect(render(emptyDraft())).not.toContain(es.dungeons.pinForm.targetFloor);
    expect(render({ ...emptyDraft(), kind: "loot" })).not.toContain(
      es.dungeons.pinForm.targetFloor,
    );
    const html = render({ ...emptyDraft(), kind: "stairs" });
    expect(html).toContain(es.dungeons.pinForm.targetFloor);
    expect(html).toContain("data-pin-floor");
    // lista los demás pisos y deja no elegir ninguno
    expect(html).toContain("Sótano");
    expect(html).toContain("Torre");
    expect(html).toContain(es.dungeons.pinForm.noFloor);
  });

  it("la cantidad va de 1 a 999", () => {
    const html = render(emptyDraft());
    expect(html).toMatch(/<input[^>]*data-pin-quantity[^>]*>/);
    const input = html.match(/<input[^>]*data-pin-quantity[^>]*>/)?.[0] ?? "";
    expect(input).toContain('min="1"');
    expect(input).toContain('max="999"');
    expect(input).toContain('type="number"');
  });

  it("un pin existente trae sus valores", () => {
    const html = render(draftOfPin(existing), { isNew: false });
    expect(html).toContain('value="Orco jefe"');
    expect(html).toMatch(/data-pin-quantity[^>]*value="3"|value="3"[^>]*data-pin-quantity/);
    expect(html).toContain("Duerme hasta el segundo turno.");
    expect(html).toMatch(/<option[^>]*value="enemy"[^>]*selected/);
    // la página destino se muestra y se puede quitar
    expect(html).toContain(es.dungeons.pinForm.targetPage("Clan del Colmillo"));
    expect(html).toContain("data-pin-clear-page");
    // un pin existente se puede borrar; uno nuevo, no
    expect(html).toContain("data-pin-delete");
    expect(render(emptyDraft())).not.toContain("data-pin-delete");
  });

  it("trae el piso destino elegido de una escalera", () => {
    const html = render({ ...emptyDraft(), kind: "stairs", targetFloorId: "f3" });
    expect(html).toMatch(/<option[^>]*value="f3"[^>]*selected/);
  });

  it("sin página destino no ofrece quitarla", () => {
    const html = render(emptyDraft());
    expect(html).toContain(es.dungeons.pinForm.noTarget);
    expect(html).not.toContain("data-pin-clear-page");
  });

  it("tiene el botón de guardar y dice dónde cae el pin", () => {
    const html = render(emptyDraft(), { placeText: es.dungeons.pinForm.placed(0, 1) });
    expect(html).toContain("data-pin-save");
    expect(html).toContain(es.dungeons.pinForm.placed(0, 1));
  });

  it("ofrece «Visible para jugadores»: apagado en un pin nuevo y prendido si el pin ya lo es", () => {
    const off = render(emptyDraft());
    const offInput = off.match(/<input[^>]*data-pin-visible[^>]*>/)?.[0] ?? "";
    expect(offInput).toContain('type="checkbox"');
    expect(offInput).not.toContain("checked");
    expect(off).toContain(es.dungeons.pinForm.playerVisible);
    const on = render(draftOfPin(existing), { isNew: false });
    expect(on.match(/<input[^>]*data-pin-visible[^>]*>/)?.[0]).toContain("checked");
  });

  it("no deja cambiar «Visible para jugadores» mientras guarda", () => {
    const html = render(emptyDraft(), { pending: true });
    expect(html.match(/<input[^>]*data-pin-visible[^>]*>/)?.[0]).toContain("disabled");
  });
});
