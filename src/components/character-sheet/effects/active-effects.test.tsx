import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { es } from "@/i18n/es";
import type { TempEffect } from "@/lib/sheets/effects";
import { ActiveEffects } from "./active-effects";
import { splitTemps, validateTempEffect } from "./temp-effects-model";

const t = es.effects.active;

const bless: TempEffect = {
  id: "t1",
  name: "Bendición",
  durationKind: "rounds",
  roundsLeft: 3,
  isActive: true,
};
const rage: TempEffect = {
  id: "t2",
  name: "Furia",
  durationKind: "rest",
  roundsLeft: null,
  isActive: true,
};
const over: TempEffect = { ...bless, id: "t3", name: "Escudo", roundsLeft: 0, isActive: false };

const handlers = () => ({
  onUpdate: vi.fn(),
  onRemove: vi.fn(),
  openTemp: null,
  onOpenTemp: vi.fn(),
  picking: false,
  onPick: vi.fn(),
});
const render = (props: Partial<Parameters<typeof ActiveEffects>[0]> = {}) =>
  renderToStaticMarkup(
    <ActiveEffects
      temps={[bless, rage]}
      canEdit
      error={null}
      lineEditor={() => null}
      addForm={null}
      {...handlers()}
      {...props}
    />,
  );

describe("ActiveEffects", () => {
  it("shows every temporary effect with its rounds or «hasta descansar»", () => {
    const html = render();
    expect(html).toContain("Bendición");
    expect(html).toContain("Furia");
    expect(html).toContain(t.roundsShort(3));
    expect(html).toContain(t.untilRest);
  });

  it("changes the rounds of the open one only", () => {
    expect(render()).not.toContain("<input");
    const html = render({ openTemp: "t1" });
    expect(html).toContain('value="3"');
    expect(html).toContain(t.turnOff("Bendición"));
    expect(html).not.toContain(t.turnOff("Furia"));
  });

  it("puts states and temporary effects in the same card", () => {
    const html = render({
      statusesOn: [<b key="a">Cegado</b>],
      statusesOff: [<b key="b">Dormido</b>],
    });
    expect(html).toContain(`aria-label="${t.title}"`);
    expect(html).toContain("Cegado");
    expect(html).not.toContain("Dormido");
  });

  it("without effects, what can be added waits behind «Agregar»", () => {
    const props = { temps: [], statusesOff: [<b key="b">Dormido</b>] };
    expect(render(props)).toContain(es.sheets.statuses.none);
    expect(render(props)).not.toContain("Dormido");
    const open = render({ ...props, picking: true });
    expect(open).toContain("Dormido");
  });

  it("has no buttons to pass a round or to rest", () => {
    const html = render({ temps: [] });
    expect(html).not.toContain("Pasó una ronda");
    expect(html).not.toContain("Descansé");
  });

  it("puts an effect that ran out under «Terminados», not among the active ones", () => {
    const html = render({ temps: [bless, over] });
    const finished = html.indexOf(t.finished);
    expect(finished).toBeGreaterThan(-1);
    expect(html.indexOf("Escudo")).toBeGreaterThan(finished);
    expect(html.indexOf("Bendición")).toBeLessThan(finished);
  });

  it("has no «Terminados» when nothing finished", () => {
    expect(render()).not.toContain(t.finished);
  });

  it("only lets you fold the card when the person cannot edit", () => {
    const html = render({ canEdit: false, temps: [bless, rage, over] });
    expect(html).toContain("Bendición");
    expect(html.match(/<button[^>]*>/g)).toEqual([expect.stringContaining("aria-expanded")]);
    expect(html).not.toContain("<input");
  });

  it("shows an error, if there is one", () => {
    expect(render({ error: "No se pudo" })).toContain("No se pudo");
  });
});

describe("splitTemps", () => {
  it("separates the ones still running from the finished ones, keeping the order", () => {
    expect(splitTemps([over, bless, rage])).toEqual({ running: [bless, rage], finished: [over] });
  });
});

describe("validateTempEffect", () => {
  const ok = { name: " Bendición ", durationKind: "rounds" as const, roundsText: "3" };

  it("accepts a name and rounds, trimming the name", () => {
    expect(validateTempEffect(ok)).toEqual({
      ok: true,
      value: { name: "Bendición", durationKind: "rounds", rounds: 3 },
    });
  });

  it("does not ask for rounds when it lasts until rest", () => {
    expect(validateTempEffect({ ...ok, durationKind: "rest", roundsText: "" })).toEqual({
      ok: true,
      value: { name: "Bendición", durationKind: "rest" },
    });
  });

  it("rejects an empty name", () => {
    expect(validateTempEffect({ ...ok, name: "   " })).toEqual({
      ok: false,
      error: es.effects.active.form.invalidName,
    });
  });

  it.each(["-1", "10000", "1,5", "abc", ""])("rejects %j rounds", (roundsText) => {
    expect(validateTempEffect({ ...ok, roundsText })).toEqual({
      ok: false,
      error: es.effects.active.form.invalidRounds,
    });
  });

  it("accepts the limits: 0 and 9.999 rounds", () => {
    expect(validateTempEffect({ ...ok, roundsText: "0" }).ok).toBe(true);
    expect(validateTempEffect({ ...ok, roundsText: "9999" }).ok).toBe(true);
  });

  it("rejects a name longer than 80 letters", () => {
    expect(validateTempEffect({ ...ok, name: "a".repeat(81) }).ok).toBe(false);
    expect(validateTempEffect({ ...ok, name: "a".repeat(80) }).ok).toBe(true);
  });
});
