import type { ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { es } from "@/i18n/es";
import type { SheetField } from "@/lib/sheets/variables";
import { DisplayPicker } from "./bar-settings";
import { MAX_PIPS, pipValue, ResourcePips } from "./resource-pips";
import { type FieldActions, SheetFieldView } from "./sheet-field";

vi.mock("@/server/actions/effects", () => ({}));

type Clickable = ReactElement<{ onClick: () => void; children: ReactElement[] }>;

const pips = (current: number, limit: number, onChange: (value: number) => void = () => {}) =>
  ResourcePips({
    label: "Aguante",
    shape: "pips",
    current,
    limit,
    color: "red",
    disabled: false,
    onChange,
  });

describe("puntitos y casillas", () => {
  it("tocar el tercero deja 3 y tocar el último lleno lo baja", () => {
    expect(pipValue(1, 2)).toBe(3);
    expect(pipValue(3, 2)).toBe(2);
    expect(pipValue(null, 0)).toBe(1);
  });

  it("cada puesto avisa su valor", () => {
    const onChange = vi.fn();
    const buttons = (pips(1, 5, onChange) as Clickable).props.children as Clickable[];
    expect(buttons).toHaveLength(5);
    buttons[2]!.props.onClick();
    expect(onChange).toHaveBeenCalledWith(3);
  });

  it("con un máximo muy alto avisa en vez de recortar", () => {
    const html = renderToStaticMarkup(pips(1, MAX_PIPS + 1));
    expect(html).toContain(es.sheets.arrange.tooMany(MAX_PIPS));
    expect(html).not.toContain("<button");
  });
});

it("elegir puntitos en «Cómo se ve» lo avisa", () => {
  const onChange = vi.fn();
  const picker = DisplayPicker({ value: "bar", onChange }) as ReactElement<{
    options: { value: string }[];
    onChange: (value: string) => void;
  }>;
  expect(picker.props.options.map((one) => one.value)).toEqual(["bar", "pips", "boxes", "counter"]);
  picker.props.onChange("pips");
  expect(onChange).toHaveBeenCalledWith("pips");
});

const actions = {} as FieldActions;
const resource = (config: SheetField["config"]): SheetField => ({
  id: "f",
  moduleId: "m",
  key: "aguante",
  label: "Aguante",
  kind: "resource",
  config,
  value: { current: 2, max: 4 },
  formula: null,
  origin: "template",
  isHidden: false,
  position: "a0",
});
const render = (config: SheetField["config"]) =>
  renderToStaticMarkup(
    <SheetFieldView
      field={resource(config)}
      display={{ kind: "value", text: "2/4", number: 2, fromFormula: false, overridden: false }}
      canEdit
      isGm={false}
      rollFormula={null}
      multiline={false}
      error={undefined}
      actions={actions}
      breakdown={null}
      maxBreakdown={null}
      onOpenBreakdown={() => {}}
      statusEffects={null}
    />,
  );

it("cada forma se dibuja distinto", () => {
  expect(render({ display: "bar" })).toContain('role="progressbar"');
  expect(render({ display: "pips" })).toContain(es.sheets.pip("Aguante", 4));
  expect(render({ display: "boxes" })).toContain("rounded-[5px]");
  const counter = render({ display: "counter" });
  expect(counter).not.toContain('role="progressbar"');
  expect(counter).not.toContain('role="checkbox"');
});
