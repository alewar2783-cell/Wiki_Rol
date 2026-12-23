import { describe, expect, it } from "vitest";
import type { SheetAbility } from "@/lib/sheets/abilities";
import { defaultEffectRecipe } from "@/lib/sheets/effect-steps";
import { type EffectLine, resolveSheetEffects, type SheetEffects } from "@/lib/sheets/effects";
import type { SheetItem } from "@/lib/sheets/inventory";
import { fieldDisplay, type SheetField, type SheetView } from "@/lib/sheets/variables";
import { sheetNumbers } from "@/sin-conexion/sheet-numbers";
import { buildSheetCopy } from "./sheet-copy";

const field = (key: string, over: Partial<SheetField> = {}): SheetField => ({
  id: `campo-${key}`,
  moduleId: "m1",
  key,
  label: key,
  kind: "number",
  config: {},
  value: {},
  formula: null,
  origin: "template",
  isHidden: false,
  position: "a0",
  ...over,
});
const line = (over: Partial<EffectLine>): EffectLine => ({
  id: "linea",
  sourceKind: "status",
  sourceId: "origen",
  sourceName: "Bendición",
  target: "fuerza",
  step: defaultEffectRecipe().steps[0]!.key,
  value: 2,
  hidden: false,
  active: true,
  ...over,
});
const FIELDS = [
  field("fuerza", { value: { v: 10 } }),
  field("golpe", { formula: "@fuerza * 2" }),
  field("suerte_total", { formula: "@suerte + 1" }),
  field("nota_gm", { isHidden: true, label: "SECRETO-campo", value: { v: 99 } }),
];
const sheet: SheetView = {
  id: "ficha",
  worldId: "mundo",
  kind: "character",
  participationId: "p",
  mini: null,
  playthroughId: "partida",
  pageId: "pagina",
  templateId: null,
  appliedVersion: 1,
  viewer: "owner",
  character: { name: "Lyra", playerName: "Ana", portraitAssetId: null },
  modules: [
    {
      id: "m1",
      key: "m1",
      label: "Atributos",
      group: "combat" as SheetView["modules"][number]["group"],
      hud: false,
      isPublic: false,
      position: "a0",
    },
  ],
  fields: FIELDS,
};
const effects: SheetEffects = {
  recipe: defaultEffectRecipe(),
  ownRecipe: false,
  lines: [
    line({}),
    line({ id: null, sourceKind: null, sourceId: null, sourceName: null, hidden: true, value: 3 }),
    line({ target: "SECRETO-destino" }),
    line({ sourceName: "SECRETO-apagado", active: false }),
  ],
  temps: [],
};
const item = {
  id: "objeto",
  sheetId: "ficha",
  name: "Espada",
  equipped: true,
  quantity: 1,
  uses: null,
  types: [],
  rarity: null,
  grade: null,
  slotKey: "SECRETO-espacio",
  slotCost: 1,
  description: "Filo mellado",
  pageId: null,
  position: "a0",
} satisfies SheetItem;
const ability = {
  name: "SECRETO-habilidad",
  isHidden: true,
  category: null,
  costs: [],
  passiveLines: [],
  useLines: [],
} as unknown as SheetAbility;

const spark = {
  ...ability,
  id: "chispa",
  name: "Chispa",
  isHidden: false,
  costs: [
    { kind: "resource", key: "SECRETO-costo", amount: 2 },
    { kind: "resource", key: "fuerza", amount: 1 },
  ],
  usesMax: null,
  usesCurrent: null,
  recovery: "manual",
  useKind: null,
  description: "",
  pageId: null,
} as unknown as SheetAbility;

const source: Parameters<typeof buildSheetCopy>[0] = {
  worldName: "Eldoria",
  worldSlug: "eldoria",
  playthrough: "Los Lobos",
  participation: "participacion",
  path: "/w/eldoria/fichas/lyra",
  sheet,
  locked: ["suerte"],
  effects,
  inventory: {
    items: [item],
    deleted: [{ ...item, name: "SECRETO-papelera" }],
    incoming: [],
    outgoing: [{ id: "x", name: "SECRETO-envio", quantity: 1, toCharacter: "Tork" }],
    options: { types: [], rarities: [] },
    mates: [{ sheetId: "x", characterName: "SECRETO-companero" }],
  },
  abilities: {
    abilities: [ability, spark],
    deleted: [],
    categories: [],
    extraCategories: [],
    policy: "warn",
    lastUse: null,
  },
  tabs: [],
  pages: new Map(),
  portrait: null,
};
const copy = buildSheetCopy(source);

describe("buildSheetCopy", () => {
  it("no viaja nada oculto, ni la papelera, ni de dónde viene un efecto", () => {
    const text = JSON.stringify(copy);
    expect(text).not.toContain("SECRETO");
    expect(text).not.toMatch(/hidden|Bendición|origen/);
    // Un espacio que no ve en su ficha se cambia con internet, sin decir cuál es
    expect(copy.items).toMatchObject([{ name: "Espada", slot: null, fixed: ["slot_key"] }]);
    // Ni a qué apunta un costo que no ve
    expect(copy.abilities).toMatchObject([
      { name: "Chispa", costs: [{ kind: "resource", key: "fuerza", amount: 1 }], fixed: ["costs"] },
    ]);
    // Los dos que actúan, indistinguibles: el que ve y el anónimo
    expect(copy.effects.lines.map((one) => Object.keys(one))).toEqual([
      ["target", "step", "value"],
      ["target", "step", "value"],
    ]);
  });

  it("lleva las etapas de una invocación, y sin marcar ninguna la actual es la primera", () => {
    const stage = { form: "", price: "", stats: [], abilities: [] };
    const block = {
      id: "b1",
      type: "stages" as const,
      title: "Lobo",
      text: "Gris",
      current: null,
      stages: [
        {
          ...stage,
          id: "e1",
          name: "Cría",
          stats: [{ id: "d1", label: "Vida", value: "12" }],
          abilities: [{ id: "h1", name: "Morder", text: "1d6", passive: false }],
        },
        { ...stage, id: "e2", name: "Adulto" },
      ],
    };
    const withStages = buildSheetCopy({
      ...source,
      tabs: [{ id: "t1", name: "Lobo", blocks: [block] }],
    });
    expect(withStages.tabs[0]!.blocks).toEqual([
      {
        kind: "stages",
        title: "Lobo",
        text: "Gris",
        stages: [
          {
            ...stage,
            name: "Cría",
            current: true,
            stats: [{ label: "Vida", value: "12" }],
            abilities: [{ name: "Morder", text: "1d6", passive: false }],
          },
          { ...stage, name: "Adulto", current: false },
        ],
      },
    ]);
  });

  it("el dispositivo calcula los mismos números que la web", () => {
    const { show } = sheetNumbers(copy);
    const shown = Object.fromEntries(copy.modules[0]!.fields.map((one) => [one.key, show(one)]));
    const { variables } = resolveSheetEffects(FIELDS.slice(0, 3), ["suerte"], effects, [item], []);
    const web = fieldDisplay(FIELDS[1]!, variables);
    expect(web.kind === "value" && web.text).toBe(shown.golpe);
    expect(shown.golpe).not.toBe("20"); // los efectos cuentan
    expect(shown.suerte_total).toBe("oculto");
  });
});
