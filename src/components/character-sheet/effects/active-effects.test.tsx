import { isValidElement, type ReactElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { es } from "@/i18n/es";
import type { TempEffect } from "@/lib/sheets/effects";
import { ActiveEffects } from "./active-effects";
import { advanceNotice, restNotice, splitTemps, validateTempEffect } from "./temp-effects-model";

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
  onAdvance: vi.fn(),
  onRest: vi.fn(),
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
      notice={null}
      error={null}
      lineEditor={() => null}
      addForm={null}
      {...handlers()}
      {...props}
    />,
  );

/** Busca, en lo que devuelve el componente, los elementos que cumplen algo (sin expandir otros componentes). */
function findAll(node: ReactNode, test: (element: ReactElement) => boolean): ReactElement[] {
  if (Array.isArray(node)) return node.flatMap((child) => findAll(child, test));
  if (!isValidElement(node)) return [];
  const element = node as ReactElement<{ children?: ReactNode }>;
  return [...(test(element) ? [element] : []), ...findAll(element.props.children, test)];
}
const textOf = (node: ReactNode): string =>
  Array.isArray(node)
    ? node.map(textOf).join("")
    : isValidElement(node)
      ? textOf((node as ReactElement<{ children?: ReactNode }>).props.children)
      : typeof node === "string" || typeof node === "number"
        ? String(node)
        : "";
const buttonNamed = (tree: ReactNode, name: string) =>
  findAll(tree, (element) => element.type === "button" && textOf(element).trim() === name)[0] as
    ReactElement<{ onClick: () => void }> | undefined;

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

  it("without effects, what can be added waits behind «Agregar», but the round and the rest are at hand", () => {
    const props = { temps: [], statusesOff: [<b key="b">Dormido</b>] };
    expect(render(props)).toContain(es.sheets.statuses.none);
    // Sin efectos también hacen falta: las invocaciones duran rondas y las habilidades recuperan usos
    expect(render(props)).toContain(t.advance);
    expect(render(props)).toContain(t.rest);
    expect(render(props)).not.toContain("Dormido");
    const open = render({ ...props, picking: true });
    expect(open).toContain("Dormido");
  });

  it("«Pasó una ronda» calls onAdvance once per tap", () => {
    const props = handlers();
    const tree = ActiveEffects({
      temps: [bless, rage],
      canEdit: true,
      notice: null,
      error: null,
      lineEditor: () => null,
      addForm: null,
      ...props,
    });
    const button = buttonNamed(tree, t.advance);
    expect(button).toBeDefined();
    button?.props.onClick();
    expect(props.onAdvance).toHaveBeenCalledTimes(1);
    button?.props.onClick();
    expect(props.onAdvance).toHaveBeenCalledTimes(2);
    buttonNamed(tree, t.rest)?.props.onClick();
    expect(props.onRest).toHaveBeenCalledTimes(1);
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

  it("says which effects ended", () => {
    expect(render({ notice: t.ended(["Bendición"]) })).toContain("Bendición");
    expect(t.ended(["A", "B"])).toBe("Terminaron: A, B.");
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

describe("the notices of a round and a rest", () => {
  it("tells what ended and how many uses were recovered after a round", () => {
    expect(advanceNotice([], 0)).toBeNull();
    expect(advanceNotice(["Bendición"], 0)).toBe(t.ended(["Bendición"]));
    expect(advanceNotice([], 1)).toBe(t.recovered(1));
    expect(advanceNotice(["Bendición"], 2)).toBe(`${t.ended(["Bendición"])} ${t.recovered(2)}`);
  });

  it("also tells which minis ended", () => {
    expect(advanceNotice([], 0, ["Lobo gris"])).toBe(es.minis.ended(["Lobo gris"]));
    expect(advanceNotice(["Bendición"], 1, ["Lobo gris"])).toBe(
      `${t.ended(["Bendición"])} ${t.recovered(1)} ${es.minis.ended(["Lobo gris"])}`,
    );
    expect(restNotice(0, 0, ["Piedra"])).toBe(es.minis.ended(["Piedra"]));
    expect(restNotice(1, 0, ["Piedra"])).toBe(`${t.restEnded(1)} ${es.minis.ended(["Piedra"])}`);
  });

  it("tells how many effects turned off and how many uses were recovered after a rest", () => {
    expect(restNotice(0, 0)).toBeNull();
    expect(restNotice(1, 0)).toBe(t.restEnded(1));
    expect(restNotice(0, 3)).toBe(t.recovered(3));
    expect(restNotice(2, 3)).toBe(`${t.restEnded(2)} ${t.recovered(3)}`);
  });

  it("speaks in the singular for one use", () => {
    expect(t.recovered(1)).toBe("Se recuperó 1 uso.");
    expect(t.recovered(2)).toBe("Se recuperaron 2 usos.");
  });
});
