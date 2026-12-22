import { beforeEach, describe, expect, test, vi } from "vitest";
import { es } from "@/i18n/es";
import { defaultEffectRecipe } from "@/lib/sheets/effects-recipe";
import { buildTemplateFile } from "@/lib/template-files/format";
import {
  exportTemplates,
  importTemplates,
  listOtherWorldTemplates,
  previewTemplateImport,
} from "./template-files";

type Row = { id: string; world_id: string; name: string; kind: string; definition: unknown };

const mocks = vi.hoisted(() => ({
  getViewAs: vi.fn(),
  getWorldContext: vi.fn(),
  listMyWorlds: vi.fn(),
  rpc: vi.fn(),
  refresh: vi.fn(),
  rows: [] as unknown[],
  pages: [] as unknown[],
}));

vi.mock("next/cache", () => ({ refresh: mocks.refresh }));
vi.mock("@/server/read", () => ({
  readOrThrow: async (query: PromiseLike<{ data: unknown }>) => (await query).data,
}));
vi.mock("@/server/queries/view-as", () => ({ getViewAs: mocks.getViewAs }));
vi.mock("@/server/queries/effects", () => ({
  getWorldEffectRecipe: async () => defaultEffectRecipe(),
}));
vi.mock("@/server/queries/worlds", () => ({
  getWorldContext: mocks.getWorldContext,
  listMyWorlds: mocks.listMyWorlds,
}));
vi.mock("@/server/supabase", () => ({
  createSupabaseServerClient: async () => ({
    rpc: mocks.rpc,
    from: (table: string) => {
      let rows = (table === "templates" ? mocks.pages : mocks.rows) as Row[];
      const query = {
        select: () => query,
        order: () => query,
        eq: (column: keyof Row, value: string) => {
          rows = rows.filter((row) => row[column] === value);
          return query;
        },
        in: (column: keyof Row, values: string[]) => {
          rows = rows.filter((row) => values.includes(row[column] as string));
          return query;
        },
        then: (done: (result: { data: Row[] }) => unknown) => done({ data: rows }),
      };
      return query;
    },
  }),
}));

const uuid = (digit: number) => `${digit}1111111-1111-4111-8111-111111111111`;
const definition = {
  modules: [
    {
      key: "identidad",
      label: "Identidad",
      group: "trasfondo",
      fields: [
        { key: "pacto", label: "Pacto", kind: "text", default: { text: "Le debe al faro" } },
        {
          key: "empapado",
          label: "Empapado",
          kind: "status",
          config: { effects: [{ target: "fuerza", step: "marea", value: 1 }] },
        },
      ],
    },
  ],
};
const row = (id: number, world: string, name: string, kind = "character"): Row => ({
  id: uuid(id),
  world_id: world,
  name,
  kind,
  definition,
});

const worldSlug = "islas";
const roles: Record<string, string> = { islas: "gm", costa: "gm", ajeno: "player" };
const fileOf = (...names: string[]) => ({
  from: "file" as const,
  text: buildTemplateFile(
    names.map((name) => ({ name, kind: "character" as const, definition })),
    { texts: false },
  ).text,
});
const unavailable = { ok: false, error: es.templateFiles.errors.unavailable };

beforeEach(() => {
  vi.clearAllMocks();
  mocks.getViewAs.mockResolvedValue(null);
  mocks.getWorldContext.mockImplementation(async (slug: string) =>
    roles[slug] ? { id: slug, slug, name: slug, myRole: roles[slug] } : null,
  );
  mocks.listMyWorlds.mockResolvedValue(
    Object.entries(roles).map(([slug, myRole]) => ({ id: slug, slug, name: slug, myRole })),
  );
  mocks.pages = [];
  mocks.rows = [
    row(1, "islas", "Navegante"),
    row(2, "costa", "Farero"),
    row(3, "ajeno", "Secreta"),
    row(4, "islas", "Grumete", "mini"),
  ];
  mocks.rpc.mockImplementation(async (name: string) => ({
    data: name === "create_sheet_template" ? uuid(9) : null,
    error: null,
  }));
});

const everything = (slug: string) =>
  Promise.all([
    exportTemplates({ worldSlug: slug, templateIds: [uuid(1)], texts: false }),
    previewTemplateImport({ worldSlug: slug, source: fileOf("Farero") }),
    importTemplates({ worldSlug: slug, source: fileOf("Farero"), picks: [0] }),
    listOtherWorldTemplates(slug),
  ]);

describe("quién puede", () => {
  test("a un jugador se le responde igual que si el mundo no existiera", async () => {
    const all = [unavailable, unavailable, unavailable, unavailable];
    expect(await everything("ajeno")).toEqual(all);
    expect(await everything("no-existe")).toEqual(all);
    expect(mocks.rpc).not.toHaveBeenCalled();
  });

  test("en «Ver como…» se rechaza todo", async () => {
    mocks.getViewAs.mockResolvedValue({ id: "p" });
    expect(await everything("islas")).toEqual([unavailable, unavailable, unavailable, unavailable]);
    expect(mocks.rpc).not.toHaveBeenCalled();
  });

  test("traer: ni de un mundo ajeno, ni una plantilla que es de otro mundo", async () => {
    const from = (slug: string, id: number) =>
      previewTemplateImport({
        worldSlug,
        source: { from: "world", slug, templateIds: [uuid(id)], texts: false },
      });
    expect(await from("ajeno", 3)).toEqual(unavailable);
    expect(await from("no-existe", 3)).toEqual(unavailable);
    expect(await from("costa", 3)).toEqual(unavailable);
  });

  test("solo se ofrecen los otros mundos donde es GM", async () => {
    expect(await listOtherWorldTemplates(worldSlug)).toEqual({
      ok: true,
      worlds: [
        {
          slug: "costa",
          name: "costa",
          templates: [{ id: uuid(2), name: "Farero", type: es.templateFiles.kinds.character }],
        },
      ],
    });
  });
});

test("el archivo no lleva identificadores ni los textos, salvo que se pidan", async () => {
  const input = { worldSlug, templateIds: [uuid(1)] };
  const bare = await exportTemplates({ ...input, texts: false });
  const full = await exportTemplates({ ...input, texts: true });
  if (!bare.ok || !full.ok) throw new Error("no exportó");
  expect(bare.text).not.toMatch(/faro|1111|islas/);
  expect(full.text).toContain("Le debe al faro");
});

test("la vista previa dice el nombre nuevo, lo que se quitó y los efectos sin receta", async () => {
  mocks.rows.push(row(5, "costa", "Navegante"));
  const result = await previewTemplateImport({
    worldSlug,
    source: { from: "world", slug: "costa", templateIds: [uuid(5)], texts: false },
  });
  expect(result).toEqual({
    ok: true,
    entries: [
      {
        ok: true,
        name: "Navegante (2)",
        renamedFrom: "Navegante",
        summary: es.templateFiles.summary(es.templateFiles.kinds.character, 1, 2),
        removed: [es.templateFiles.removed.text("Pacto")],
        idle: ["Empapado"],
        texts: [],
      },
    ],
  });
  expect(mocks.rpc).not.toHaveBeenCalled();
});

describe("importar", () => {
  test("crea y guarda solo las elegidas, y dos iguales no se pisan", async () => {
    const result = await importTemplates({
      worldSlug,
      source: fileOf("Navegante", "Otra", "Navegante"),
      picks: [0, 2],
    });
    expect(result).toEqual({
      ok: true,
      created: ["Navegante (2)", "Navegante (3)"],
      failed: [],
      leftover: [],
    });
    expect(mocks.rpc.mock.calls.map(([name]) => name)).toEqual([
      "create_sheet_template",
      "save_sheet_template",
      "create_sheet_template",
      "save_sheet_template",
    ]);
  });

  test("si falla el guardado, borra la plantilla vacía", async () => {
    mocks.rpc.mockImplementation(async (name: string) => ({
      data: name === "create_sheet_template" ? uuid(9) : null,
      error: name === "save_sheet_template" ? { code: "22023" } : null,
    }));
    const result = await importTemplates({ worldSlug, source: fileOf("Farero"), picks: [0] });
    expect(result).toEqual({ ok: true, created: [], failed: ["Farero"], leftover: [] });
    expect(mocks.rpc).toHaveBeenLastCalledWith("delete_sheet_template", {
      p_template_id: uuid(9),
    });
  });

  test("si tampoco se puede borrar, lo dice", async () => {
    mocks.rpc.mockImplementation(async (name: string) => ({
      data: name === "create_sheet_template" ? uuid(9) : null,
      error: name === "create_sheet_template" ? null : { code: "XX000" },
    }));
    const result = await importTemplates({ worldSlug, source: fileOf("Farero"), picks: [0] });
    expect(result).toMatchObject({ created: [], failed: [], leftover: ["Farero"] });
  });
});

describe("plantillas de página", () => {
  const page = (id: number, world: string, name: string, extra: object = {}) => ({
    id: uuid(id),
    world_id: world,
    name,
    kind: "place",
    icon: null,
    description: "",
    is_default: false,
    blocks: [],
    infobox: {
      properties: [{ key: "clima", label: "Clima", type: "text", visibility: "all", value: null }],
      images: [],
    },
    ...extra,
  });
  const calls = () => mocks.rpc.mock.calls.map(([name]) => name);
  beforeEach(() => {
    mocks.rpc.mockImplementation(async (name: string) => ({
      data: name.startsWith("create_") ? uuid(9) : null,
      error: null,
    }));
  });

  test("un paquete de ficha y página se previsualiza y entra junto, sin pisar a nadie", async () => {
    mocks.pages = [page(6, "costa", "Lugar"), page(7, "islas", "Lugar", { is_default: true })];
    const source = {
      from: "world" as const,
      slug: "costa",
      templateIds: [uuid(6), uuid(2)],
      texts: false,
    };
    const preview = await previewTemplateImport({ worldSlug, source });
    expect(preview).toMatchObject({
      ok: true,
      entries: [
        {
          ok: true,
          name: "Lugar (2)",
          renamedFrom: "Lugar",
          summary: "Página · Lugar · 1 dato, 0 secciones",
        },
        { ok: true, name: "Farero", renamedFrom: null },
      ],
    });
    const result = await importTemplates({ worldSlug, source, picks: [0, 1] });
    expect(result).toMatchObject({ created: ["Lugar (2)", "Farero"], failed: [] });
    expect(calls()).toEqual([
      "create_page_template",
      "create_sheet_template",
      "save_sheet_template",
    ]);
    expect(mocks.rpc.mock.calls[0]?.[1]).toMatchObject({
      p_world_id: "islas",
      p_name: "Lugar (2)",
      p_kind: "place",
    });
  });

  test("si el GM dejó un tipo sin habitual, lo importado no la ocupa", async () => {
    mocks.pages = [page(6, "costa", "Lugar"), page(7, "islas", "Pueblo")];
    await importTemplates({
      worldSlug,
      source: { from: "world", slug: "costa", templateIds: [uuid(6)], texts: false },
      picks: [0],
    });
    expect(mocks.rpc).toHaveBeenLastCalledWith("set_default_page_template", {
      p_template_id: uuid(9),
      p_on: false,
    });
  });
});
