import { describe, expect, test } from "vitest";
import { defaultEffectRecipe } from "@/lib/sheets/effects-recipe";
import { withoutLinks } from "./clean";
import {
  buildTemplateFile,
  fieldsWithText,
  freeName,
  idleEffects,
  MAX_TEMPLATE_FIELDS,
  MAX_TEMPLATE_NAME,
  type ReadEntry,
  readTemplateFile,
  TEMPLATE_FILE_FORMAT,
} from "./format";
import { MAX_TEMPLATE_FILE_BYTES, MAX_TEMPLATES_PER_FILE } from "./limits";

const identity = (fields: unknown[] = []) => ({
  key: "identidad",
  label: "Identidad",
  group: "trasfondo",
  fields,
});
const text = (value: string) => ({
  key: "pacto",
  label: "Pacto",
  kind: "text",
  default: { text: value },
});
const sheet = (fields: unknown[] = [], extra: object = {}) => ({
  type: "sheet",
  name: "Navegante",
  kind: "character",
  definition: { modules: [identity(fields)], ...extra },
});
const file = (templates: unknown, extra: object = {}) =>
  JSON.stringify({ format: TEMPLATE_FILE_FORMAT, version: 1, templates, ...extra });

function entries(source: string): ReadEntry[] {
  const result = readTemplateFile(source);
  if (!result.ok) throw new Error(result.problem);
  return result.entries;
}
function accepted(source: string) {
  const [entry] = entries(source);
  if (!entry?.ok || entry.template.type !== "sheet") throw new Error(JSON.stringify(entry));
  return { ...entry, template: entry.template };
}

describe("el sobre del archivo", () => {
  test.each([
    ["no es JSON", "hola", "notJson"],
    ["es otra cosa", JSON.stringify({ modules: [] }), "notOurs"],
    ["templates no es una lista", file({}), "notOurs"],
    ["es de una versión más nueva", file([sheet()], { version: 2 }), "newer"],
    ["está vacío", file([]), "empty"],
    ["trae demasiadas", file(Array(MAX_TEMPLATES_PER_FILE + 1).fill(sheet())), "tooMany"],
    ["pesa demasiado", " ".repeat(MAX_TEMPLATE_FILE_BYTES + 1), "tooBig"],
  ])("%s", (_, source, problem) => {
    expect(readTemplateFile(source)).toEqual({ ok: false, problem });
  });

  test("acepta la marca de orden de bytes que agregan algunos editores", () => {
    expect(entries(`\uFEFF${file([sheet()])}`)).toHaveLength(1);
  });

  test("una plantilla mala o de un tipo futuro no frena a las demás", () => {
    const result = entries(
      file([
        { type: "mazmorra", name: "Lugar", blocks: [] },
        { ...sheet(), name: "Rota", definition: { modules: [] } },
        7,
        sheet(),
      ]),
    );
    expect(result.map((entry) => (entry.ok ? "entra" : entry.reason))).toEqual([
      "unknownType",
      "invalid",
      "invalid",
      "entra",
    ]);
    expect(result[0]).toMatchObject({ name: "Lugar" });
    expect(result[1]).toMatchObject({ detail: expect.stringContaining("identidad") });
  });

  test("un archivo con miles de listas anidadas no se lee", () => {
    const nested = `${"[".repeat(50_000)}${"]".repeat(50_000)}`;
    expect(readTemplateFile(nested)).toEqual({ ok: false, problem: "notOurs" });
  });

  test("tope de campos por plantilla", () => {
    const many = Array.from({ length: MAX_TEMPLATE_FIELDS + 1 }, (_, index) => ({
      key: `c${index}`,
      label: "Campo",
      kind: "number",
    }));
    expect(entries(file([sheet(many)]))[0]).toMatchObject({ ok: false, reason: "tooLarge" });
  });
});

describe("un archivo ajeno", () => {
  test("lo desconocido se quita y se avisa dónde estaba", () => {
    const entry = accepted(
      file([
        sheet([
          {
            key: "vida",
            label: "Vida",
            kind: "resource",
            asset_id: "x",
            config: { display: "bar", color: "url(x)", image: "x" },
            default: { current: "muchos" },
          },
        ]),
      ]),
    );
    expect(entry.template.definition.modules[0]?.fields[0]).toEqual({
      key: "vida",
      label: "Vida",
      kind: "resource",
      config: { display: "bar" },
    });
    expect(entry.removed).toEqual([
      { where: "Vida", reason: "unknown" },
      { where: "Vida", reason: "color" },
      { where: "Vida", reason: "default" },
    ]);
  });

  test("los caracteres que la base rechaza o que disfrazan un nombre no entran", () => {
    const entry = accepted(file([{ ...sheet(), name: " Nave\u0000gante\u202e\ud800 " }]));
    expect(entry.template.name).toBe("Navegante");
  });

  test("lo oculto sigue oculto", () => {
    const entry = accepted(file([sheet([{ ...text(""), hidden: true }])]));
    expect(entry.template.definition.modules[0]?.fields[0]?.hidden).toBe(true);
  });

  test("una mini-ficha no trae mini-fichas", () => {
    const minis = { key: "minifichas", label: "Aliados", group: "minifichas", fields: [] };
    const entry = accepted(
      file([{ ...sheet(), kind: "mini", definition: { modules: [identity(), minis] } }]),
    );
    expect(entry.template.definition.modules).toHaveLength(1);
    expect(entry.removed).toEqual([{ where: "Aliados", reason: "minis" }]);
  });

  test("los colores de opciones que no existen se descartan", () => {
    const itemOptions = { types: ["Farol"], rarities: [], colors: { Farol: "link", Otro: "link" } };
    const entry = accepted(file([sheet([], { itemOptions })]));
    expect(entry.template.definition.itemOptions?.colors).toEqual({ Farol: "link" });
  });
});

describe("exportar", () => {
  const source = (value: string) => ({
    name: "Navegante",
    kind: "character" as const,
    definition: sheet([text(value)]).definition,
  });

  test("sin textos: solo la estructura", () => {
    const built = buildTemplateFile([source("Debe un favor al faro")], { texts: false });
    expect(built.text).not.toContain("faro");
    expect(built.removed).toEqual([[{ where: "Pacto", reason: "text" }]]);
    expect(fieldsWithText(accepted(built.text).template.definition)).toEqual([]);
  });

  test("con textos: van, sin imágenes, enlaces al mundo ni identificadores", () => {
    const built = buildTemplateFile(
      [
        source(
          "Ver ![mapa](https://x.test/a.png) y [el faro](/w/costa-gris/p/11111111-1111-4111-8111-111111111111)",
        ),
      ],
      { texts: true },
    );
    expect(accepted(built.text).template.definition.modules[0]?.fields[0]?.default).toEqual({
      text: "Ver  y el faro",
    });
    expect(built.text).not.toMatch(/costa-gris|x\.test|1111/);
    expect(built.removed).toEqual([[{ where: "Pacto", reason: "links" }]]);
  });

  test("lo exportado se vuelve a leer igual", () => {
    const definition = sheet([
      { key: "fuerza", label: "Fuerza", kind: "number", formula: "1 + 2", default: { number: 3 } },
    ]).definition;
    const built = buildTemplateFile([{ name: "Grumete", kind: "mini", definition }], {
      texts: false,
    });
    expect(accepted(built.text)).toEqual({
      ok: true,
      template: { type: "sheet", name: "Grumete", kind: "mini", definition },
      removed: [],
    });
  });

  test("un enlace de afuera no se toca", () => {
    expect(withoutLinks("[reglas](https://ejemplo.test/r)")).toBe(
      "[reglas](https://ejemplo.test/r)",
    );
  });
});

describe("freeName", () => {
  test.each([
    ["Lugar", ["Otro"], "Lugar"],
    ["Lugar", ["lugar "], "Lugar (2)"],
    ["Lugar", ["Lugar", "Lugar (2)"], "Lugar (3)"],
    ["Lugar (2)", ["Lugar (2)"], "Lugar (3)"],
  ])("%s con %j", (name, taken, expected) => {
    expect(freeName(name, taken)).toBe(expected);
  });

  test("no pasa el largo máximo", () => {
    const long = "a".repeat(MAX_TEMPLATE_NAME);
    expect(freeName(long, [long])).toHaveLength(MAX_TEMPLATE_NAME);
  });
});

test("idleEffects: los efectos de un paso que la receta no tiene", () => {
  const status = (key: string, label: string, step: string) => ({
    key,
    label,
    kind: "status",
    config: { effects: [{ target: "fuerza", step, value: 1 }] },
  });
  const entry = accepted(
    file([sheet([status("a", "Mareado", "sumar"), status("b", "Empapado", "marea")])]),
  );
  expect(idleEffects(entry.template.definition, defaultEffectRecipe())).toEqual(["Empapado"]);
});
