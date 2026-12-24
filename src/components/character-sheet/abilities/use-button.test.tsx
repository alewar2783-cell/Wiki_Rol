import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, test, vi } from "vitest";
import type { SheetAbility } from "@/lib/sheets/abilities";
import type { RollEntry } from "@/lib/dice/log";
import type { SheetField } from "@/lib/sheets/variables";
import { UseEntry } from "../../dice/use-entry";
import { CostsEditor } from "./costs-editor";
import { NegativeMark } from "./negative-mark";
import { UseButton } from "./use-button";
import { UseConfirmDialog } from "./use-confirm-dialog";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: () => {}, push: () => {} }) }));

const ability = (extra: Partial<SheetAbility> = {}): SheetAbility => ({
  id: "a",
  name: "Bola de fuego",
  category: null,
  level: null,
  rangeText: null,
  description: "",
  pageId: null,
  costs: [],
  usesMax: null,
  usesCurrent: null,
  recovery: "manual",
  isActive: true,
  starred: false,
  isHidden: false,
  notify: "all",
  useName: null,
  useKind: null,
  useRounds: null,
  useMode: "renew",
  catalogAbilityId: null,
  position: "a0",
  passiveLines: [],
  useLines: [],
  ...extra,
});

describe("UseButton", () => {
  test("una competencia sin costo, usos ni efecto no tiene botón Usar", () => {
    expect(
      renderToStaticMarkup(<UseButton ability={ability()} pending={false} onUse={() => {}} />),
    ).toBe("");
  });

  test("con un costo, usos o efecto, sí; y se desactiva mientras se guarda", () => {
    const costly = ability({ costs: [{ kind: "resource", key: "mana", amount: 3 }] });
    const idle = renderToStaticMarkup(
      <UseButton ability={costly} pending={false} onUse={() => {}} />,
    );
    expect(idle).toContain("Usar Bola de fuego");
    expect(idle).not.toContain('disabled=""');
    expect(renderToStaticMarkup(<UseButton ability={costly} pending onUse={() => {}} />)).toContain(
      "disabled",
    );
    expect(
      renderToStaticMarkup(
        <UseButton
          ability={ability({ usesMax: 2, usesCurrent: 2 })}
          pending={false}
          onUse={() => {}}
        />,
      ),
    ).toContain("Usar");
    expect(
      renderToStaticMarkup(
        <UseButton ability={ability({ useKind: "rest" })} pending={false} onUse={() => {}} />,
      ),
    ).toContain("Usar");
  });
});

describe("UseConfirmDialog", () => {
  test("dice cuánto quedaría y ofrece Usar y Cancelar", () => {
    const html = renderToStaticMarkup(
      <UseConfirmDialog message="Quedaría en −45/100." onConfirm={() => {}} onCancel={() => {}} />,
    );
    expect(html).toContain('role="dialog"');
    expect(html).toContain("Quedaría en −45/100.");
    expect(html).toContain("¿Usar igual?");
    expect(html).toContain(">Usar<");
    expect(html).toContain(">Cancelar<");
  });
});

describe("UseEntry", () => {
  const entry = (extra: Partial<RollEntry> = {}): RollEntry => ({
    id: "r",
    createdAt: "2026-10-30T10:00:00Z",
    session: null,
    who: { player: "Ana", character: "Lyra", gm: false },
    mine: true,
    offline: false,
    visibility: "all",
    secret: false,
    label: null,
    expression: "",
    originalFormula: null,
    modifiers: [],
    result: null,
    kind: "use",
    message: "Lyra usó Bola de fuego",
    undoneAt: null,
    ...extra,
  });

  test("se ve como una línea de texto", () => {
    const html = renderToStaticMarkup(<UseEntry entry={entry()} />);
    expect(html).toContain("Lyra usó Bola de fuego");
    expect(html).not.toContain("<s>");
  });

  test("una deshecha se ve tachada y dice «deshecho»", () => {
    const html = renderToStaticMarkup(
      <UseEntry entry={entry({ undoneAt: "2026-10-30T10:05:00Z" })} />,
    );
    expect(html).toContain("<s>Lyra usó Bola de fuego</s>");
    expect(html).toContain("deshecho");
  });
});

describe("CostsEditor", () => {
  const field = (key: string, label: string): SheetField => ({
    id: key,
    moduleId: "m",
    key,
    label,
    kind: "resource",
    config: {},
    value: {},
    formula: null,
    origin: "template",
    isHidden: false,
    position: "a",
  });
  const context = { fields: [field("mana", "Maná")], items: [{ id: "i1", name: "Poción" }] };

  test("un costo cuyo recurso ya no existe se marca", () => {
    const html = renderToStaticMarkup(
      <CostsEditor
        costs={[
          { kind: "resource", key: "ki", amount: 2 },
          { kind: "item", itemId: "i1", amount: 1 },
        ]}
        context={context}
        onChange={() => {}}
      />,
    );
    expect(html).toContain("ya no existe");
    expect(html).toContain("Poción");
  });

  test("con cinco costos ya no se puede agregar otro", () => {
    const five = Array.from({ length: 5 }, () => ({
      kind: "resource" as const,
      key: "mana",
      amount: 1,
    }));
    const html = renderToStaticMarkup(
      <CostsEditor costs={five} context={context} onChange={() => {}} />,
    );
    expect(html).toMatch(/<button[^>]*disabled=""[^>]*>[\s\S]*?Agregar costo/);
  });
});

describe("NegativeMark", () => {
  test("aparece solo con el número bajo 0", () => {
    expect(renderToStaticMarkup(<NegativeMark current={-45} />)).toContain("en negativo");
    expect(renderToStaticMarkup(<NegativeMark current={0} />)).toBe("");
    expect(renderToStaticMarkup(<NegativeMark current={null} />)).toBe("");
  });
});
