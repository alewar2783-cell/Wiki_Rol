"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { es } from "@/i18n/es";
import type { Json } from "@/lib/database.types";
import type { EffectRecipe } from "@/lib/sheets/effects-recipe";
import type { Removed, RemovedReason } from "@/lib/template-files/clean";
import {
  buildTemplateFile,
  fieldsWithText,
  type FileProblem,
  freeName,
  idleEffects,
  type ReadEntry,
  type SheetTemplateFile,
  readTemplateFile,
  type TemplateFileEntry,
  type TemplateSourceItem,
} from "@/lib/template-files/format";
import { MAX_TEMPLATES_PER_FILE } from "@/lib/template-files/limits";
import {
  MAX_PAGE_NAME,
  pageContent,
  pageFromRow,
  pageSections,
  type PageTemplateFile,
  pageWritten,
} from "@/lib/template-files/page";
import { isTemplateKind } from "@/lib/templates/kinds";
import { getWorldEffectRecipe } from "@/server/queries/effects";
import { getViewAs } from "@/server/queries/view-as";
import { getWorldContext, listMyWorlds } from "@/server/queries/worlds";
import { readOrThrow } from "@/server/read";
import { createSupabaseServerClient } from "@/server/supabase";

// Exportar, importar y traer plantillas de ficha y de página. Solo el GM y nunca en «Ver como…»; a cualquier otro se le responde
// igual que si el mundo o la plantilla no existieran. El navegador no manda nunca una plantilla «ya revisada»: la vista
// previa y la importación leen el archivo desde cero.

type Failure = { ok: false; error: string };
type Result<T> = ({ ok: true } & T) | Failure;

const t = es.templateFiles;
const failure = (error: string): Failure => ({ ok: false, error });
const unavailable = () => failure(t.errors.unavailable);

const slugSchema = z.string().min(1).max(100);
const idsSchema = z.array(z.uuid()).min(1).max(MAX_TEMPLATES_PER_FILE);

/** El mundo, si quien llama es su GM y no está en «Ver como…». */
async function gmWorld(slug: string): Promise<{ id: string; name: string; slug: string } | null> {
  const world = await getWorldContext(slug);
  if (!world || world.myRole !== "gm" || (await getViewAs(world))) return null;
  return { id: world.id, name: world.name, slug: world.slug };
}

const kindOf = (kind: string) => (kind === "mini" ? ("mini" as const) : ("character" as const));

/** Las plantillas pedidas, de ficha o de página, en el orden pedido. Null si falta alguna: no se dice cuál ni por qué. */
async function readTemplates(
  worldId: string,
  ids: readonly string[],
): Promise<TemplateSourceItem[] | null> {
  const supabase = await createSupabaseServerClient();
  const [sheets, pages] = await Promise.all([
    readOrThrow(
      supabase
        .from("sheet_templates")
        .select("id, name, kind, definition")
        .eq("world_id", worldId)
        .in("id", [...ids]),
      "templateFiles.fichas",
    ),
    readOrThrow(
      supabase
        .from("templates")
        .select("id, name, kind, icon, description, blocks, infobox")
        .eq("world_id", worldId)
        .in("id", [...ids]),
      "templateFiles.paginas",
    ),
  ]);
  const found = new Map<string, TemplateSourceItem>();
  for (const row of sheets ?? [])
    found.set(row.id, { name: row.name, kind: kindOf(row.kind), definition: row.definition });
  for (const row of pages ?? []) found.set(row.id, { name: row.name, page: pageFromRow(row) });
  const items = ids.flatMap((id) => found.get(id) ?? []);
  return items.length === ids.length ? items : null;
}

const exportInput = z.strictObject({
  worldSlug: slugSchema,
  templateIds: idsSchema,
  /** Incluir los textos por defecto: pueden tener secretos, así que hay que pedirlo. */
  texts: z.boolean(),
});

export async function exportTemplates(
  raw: z.input<typeof exportInput>,
): Promise<Result<{ text: string }>> {
  const parsed = exportInput.safeParse(raw);
  if (!parsed.success) return failure(t.errors.invalid);
  const world = await gmWorld(parsed.data.worldSlug);
  const templates = world && (await readTemplates(world.id, parsed.data.templateIds));
  if (!templates) return unavailable();
  const { text } = buildTemplateFile(templates, { texts: parsed.data.texts });
  // Un archivo que después no se pueda importar no sirve: se avisa ahora
  const check = readTemplateFile(text);
  if (!check.ok) return failure(t.problems[check.problem]);
  const bad = check.entries.find((entry) => !entry.ok);
  if (bad && !bad.ok) return failure(t.errors.cannotExport(bad.name));
  return { ok: true, text };
}

const sourceSchema = z.discriminatedUnion("from", [
  z.strictObject({ from: z.literal("file"), text: z.string() }),
  z.strictObject({
    from: z.literal("world"),
    slug: slugSchema,
    templateIds: idsSchema,
    texts: z.boolean(),
  }),
]);
export type TemplateSource = z.input<typeof sourceSchema>;

type Read =
  { ok: true; entries: ReadEntry[] } | { ok: false; problem: FileProblem | "unavailable" };

/** De un archivo o de otro mundo propio: las dos cosas pasan por el mismo lector. */
async function readSource(source: z.output<typeof sourceSchema>): Promise<Read> {
  if (source.from === "file") return readTemplateFile(source.text);
  const origin = await gmWorld(source.slug);
  const templates = origin && (await readTemplates(origin.id, source.templateIds));
  if (!templates) return { ok: false, problem: "unavailable" };
  const built = buildTemplateFile(templates, { texts: source.texts });
  const read = readTemplateFile(built.text);
  if (!read.ok) return read;
  return {
    ok: true,
    entries: read.entries.map((entry, index) =>
      entry.ok ? { ...entry, removed: [...(built.removed[index] ?? []), ...entry.removed] } : entry,
    ),
  };
}

const problemText = (problem: FileProblem | "unavailable") =>
  problem === "unavailable" ? t.errors.unavailable : t.problems[problem];

/** Lo que ya hay en el mundo: los nombres, y una plantilla de mini-ficha de la cual partir (la base la exige). */
async function readTarget(worldId: string) {
  const supabase = await createSupabaseServerClient();
  const [sheets, pages] = await Promise.all([
    readOrThrow(
      supabase.from("sheet_templates").select("id, name, kind").eq("world_id", worldId),
      "templateFiles.destinoFichas",
    ),
    readOrThrow(
      supabase.from("templates").select("name, kind, is_default").eq("world_id", worldId),
      "templateFiles.destinoPaginas",
    ),
  ]);
  const names = {
    sheet: (sheets ?? []).map((row) => row.name),
    page: (pages ?? []).map((row) => row.name),
  };
  const kinds = new Set((pages ?? []).map((row) => row.kind));
  for (const row of pages ?? []) if (row.is_default) kinds.delete(row.kind);
  return {
    miniBase: sheets?.find((row) => row.kind === "mini")?.id ?? null,
    /** Los tipos de página con plantillas y sin habitual: el GM la quitó. */
    kindsWithoutDefault: kinds,
    /** El nombre con el que entra, ya anotado como ocupado. */
    takeName: (template: TemplateFileEntry) => {
      const taken = names[template.type];
      const name = freeName(
        template.name,
        taken,
        template.type === "page" ? MAX_PAGE_NAME : undefined,
      );
      taken.push(name);
      return name;
    },
  };
}

/** Una línea por motivo: «Texto ya escrito: Pacto, Historia». */
function removedLines(removed: readonly Removed[]): string[] {
  const byReason = new Map<RemovedReason, string[]>();
  for (const { where, reason } of removed) {
    byReason.set(reason, [...(byReason.get(reason) ?? []), where || t.wholeTemplate]);
  }
  return [...byReason].map(([reason, places]) => t.removed[reason](t.list([...new Set(places)])));
}

export type ImportPreviewEntry =
  | {
      ok: true;
      /** Con qué nombre entra (puede llevar «(2)»). */
      name: string;
      renamedFrom: string | null;
      /** «Ficha de personaje · 6 módulos, 31 campos» o «Página · Lugar · 5 datos, 4 secciones». */
      summary: string;
      removed: string[];
      idle: string[];
      texts: string[];
    }
  | { ok: false; name: string; reason: string };

/** Lo que se muestra de cada tipo de plantilla. */
function describe(template: TemplateFileEntry, recipe: EffectRecipe) {
  if (template.type === "page") {
    const written = pageWritten(template);
    return {
      summary: t.pageSummary(
        es.pageTemplates.kinds[template.kind],
        es.pageTemplates.summary(template.properties.length, pageSections(template)),
      ),
      idle: [],
      texts: [...written.fields, ...(written.blocks ? [t.pageText] : [])],
    };
  }
  const { modules } = template.definition;
  const fields = modules.reduce((total, module) => total + module.fields.length, 0);
  return {
    summary: t.summary(t.kinds[template.kind], modules.length, fields),
    idle: idleEffects(template.definition, recipe),
    texts: fieldsWithText(template.definition),
  };
}

const previewInput = z.strictObject({ worldSlug: slugSchema, source: sourceSchema });

/** Qué pasaría al importar, sin cambiar nada. */
export async function previewTemplateImport(
  raw: z.input<typeof previewInput>,
): Promise<Result<{ entries: ImportPreviewEntry[] }>> {
  const parsed = previewInput.safeParse(raw);
  if (!parsed.success) return failure(t.errors.invalid);
  const world = await gmWorld(parsed.data.worldSlug);
  if (!world) return unavailable();
  const read = await readSource(parsed.data.source);
  if (!read.ok) return failure(problemText(read.problem));
  const [target, recipe] = await Promise.all([
    readTarget(world.id),
    getWorldEffectRecipe(world.id),
  ]);
  return {
    ok: true,
    entries: read.entries.map((entry): ImportPreviewEntry => {
      if (!entry.ok) {
        const reason = entry.detail ? t.invalidBecause(entry.detail) : t.rejected[entry.reason];
        return { ok: false, name: entry.name || t.unnamed, reason };
      }
      const { template } = entry;
      if (template.type === "sheet" && template.kind === "mini" && !target.miniBase)
        return { ok: false, name: template.name, reason: t.rejected.noMiniBase };
      const name = target.takeName(template);
      return {
        ok: true,
        name,
        renamedFrom: name === template.name ? null : template.name,
        removed: removedLines(entry.removed),
        ...describe(template, recipe),
      };
    }),
  };
}

const importInput = previewInput.extend({
  /** Qué lugares de la lista de la vista previa entran. */
  picks: z.array(z.number().int().min(0).max(MAX_TEMPLATES_PER_FILE)).min(1),
});

export type ImportOutcome = {
  created: string[];
  failed: string[];
  /** Fallaron y además no se pudo borrar la plantilla a medio hacer: hay que borrarla a mano. */
  leftover: string[];
};

type Client = Awaited<ReturnType<typeof createSupabaseServerClient>>;
type Added = keyof ImportOutcome;

/** Crear y guardar una de ficha son dos pasos: si falla el segundo no puede quedar una plantilla a medias. */
async function addSheet(
  supabase: Client,
  worldId: string,
  name: string,
  template: SheetTemplateFile,
  miniBase: string | null,
): Promise<Added> {
  const isMini = template.kind === "mini";
  if (isMini && !miniBase) return "failed";
  const { data: id, error: createError } = await supabase.rpc("create_sheet_template", {
    p_world_id: worldId,
    p_name: name,
    p_kind: template.kind,
    ...(isMini && miniBase ? { p_from_template: miniBase } : {}),
  });
  if (createError || !id) return "failed";
  const { error: saveError } = await supabase.rpc("save_sheet_template", {
    p_template_id: id,
    p_name: name,
    // `SheetDefinition` ya pasó por su esquema: es JSON puro
    p_definition: template.definition as unknown as Json,
  });
  if (!saveError) return "created";
  const { error: deleteError } = await supabase.rpc("delete_sheet_template", { p_template_id: id });
  return deleteError ? "leftover" : "failed";
}

/** Una de página entra en un solo paso: la base la prueba antes de darla por buena. */
async function addPage(
  supabase: Client,
  worldId: string,
  name: string,
  template: PageTemplateFile,
  keepWithoutDefault: boolean,
): Promise<Added> {
  const { data: id, error } = await supabase.rpc("create_page_template", {
    p_world_id: worldId,
    p_name: name,
    p_kind: template.kind,
    // Sale de `cleanPage`: es JSON puro
    p_content: pageContent(template) as unknown as Json,
    p_description: template.description,
    ...(template.icon ? { p_icon: template.icon } : {}),
  });
  if (error || !id) return "failed";
  // La base hace habitual a la primera de un tipo sin habitual. Si el GM se la había quitado, sigue sin tener
  if (keepWithoutDefault)
    await supabase.rpc("set_default_page_template", { p_template_id: id, p_on: false });
  return "created";
}

/** Crea las plantillas elegidas. Nunca reemplaza: un nombre repetido entra con número. */
export async function importTemplates(
  raw: z.input<typeof importInput>,
): Promise<Result<ImportOutcome>> {
  const parsed = importInput.safeParse(raw);
  if (!parsed.success) return failure(t.errors.invalid);
  const world = await gmWorld(parsed.data.worldSlug);
  if (!world) return unavailable();
  const read = await readSource(parsed.data.source);
  if (!read.ok) return failure(problemText(read.problem));
  const target = await readTarget(world.id);
  const picks = new Set(parsed.data.picks);
  const chosen = read.entries.flatMap((entry, index) =>
    entry.ok && picks.has(index) ? [entry.template] : [],
  );
  if (chosen.length === 0) return failure(t.errors.nothing);

  const supabase = await createSupabaseServerClient();
  const outcome: ImportOutcome = { created: [], failed: [], leftover: [] };
  // De a una, en orden
  for (const template of chosen) {
    const name = target.takeName(template);
    const added =
      template.type === "page"
        ? await addPage(
            supabase,
            world.id,
            name,
            template,
            target.kindsWithoutDefault.has(template.kind),
          )
        : await addSheet(supabase, world.id, name, template, target.miniBase);
    outcome[added].push(name);
  }
  if (outcome.created.length + outcome.leftover.length > 0) refresh();
  return { ok: true, ...outcome };
}

export type OtherWorld = {
  slug: string;
  name: string;
  templates: { id: string; name: string; type: string }[];
};

/** Los otros mundos donde la persona es GM, con sus plantillas de ficha y de página. */
export async function listOtherWorldTemplates(
  worldSlug: string,
): Promise<Result<{ worlds: OtherWorld[] }>> {
  const slug = slugSchema.safeParse(worldSlug);
  if (!slug.success) return failure(t.errors.invalid);
  const world = await gmWorld(slug.data);
  if (!world) return unavailable();
  const mine = (await listMyWorlds()).filter((one) => one.myRole === "gm" && one.id !== world.id);
  // (un mundo que se está mirando con «Ver como…» tampoco se ofrece)
  const others = (await Promise.all(mine.map((one) => gmWorld(one.slug)))).flatMap((one) =>
    one ? [one] : [],
  );
  if (others.length === 0) return { ok: true, worlds: [] };
  const supabase = await createSupabaseServerClient();
  const ids = others.map((one) => one.id);
  const [sheets, pages] = await Promise.all([
    readOrThrow(
      supabase
        .from("sheet_templates")
        .select("id, name, kind, world_id")
        .in("world_id", ids)
        .order("name"),
      "templateFiles.otrasFichas",
    ),
    readOrThrow(
      supabase
        .from("templates")
        .select("id, name, kind, world_id")
        .in("world_id", ids)
        .order("name"),
      "templateFiles.otrasPaginas",
    ),
  ]);
  const rows = [
    ...(sheets ?? []).map((row) => ({ ...row, type: t.kinds[kindOf(row.kind)] })),
    ...(pages ?? []).map((row) => ({
      ...row,
      type: t.pageKind(es.pageTemplates.kinds[isTemplateKind(row.kind) ? row.kind : "other"]),
    })),
  ];
  return {
    ok: true,
    worlds: others.flatMap((one) => {
      const templates = rows
        .filter((row) => row.world_id === one.id)
        .map(({ id, name, type }) => ({ id, name, type }));
      return templates.length > 0 ? [{ slug: one.slug, name: one.name, templates }] : [];
    }),
  };
}
