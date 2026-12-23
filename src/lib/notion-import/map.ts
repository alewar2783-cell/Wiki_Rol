import { z } from "zod";
import { esNotionImport } from "@/i18n/notion-import";
import { blocksText, descendants, titlesOf } from "./text";
import type { ImportPlan, PageDraft } from "./types";

// El «mapa» para la IA del jugador: la app arma un archivo con el árbol (sin los textos largos) y la IA
// contesta cuál es la ficha, qué dejar fuera y cuál es el inventario. La app no llama a ninguna IA.

export const MAP_FORMAT = "wikirol-notion/1";
const SNIPPET = 100;

const short = (n: number, prefix: string) => `${prefix}${n + 1}`;

export type MapIds = { pages: Map<string, string>; tables: Map<string, string> };

/** Ids cortos y estables para hablar con la IA («p1», «t1»): los de Notion son largos y no sirven para nada. */
export function mapIds(plan: ImportPlan): MapIds {
  return {
    pages: new Map(plan.pages.map((p, i) => [p.key, short(i, "p")])),
    tables: new Map(plan.tables.map((t, i) => [t.path, short(i, "t")])),
  };
}

export function buildMapFile(plan: ImportPlan): string {
  const ids = mapIds(plan);
  const titles = titlesOf(plan.pages);
  const pathOf = (page: PageDraft): string => {
    const chain: string[] = [];
    for (
      let at: PageDraft | undefined = page;
      at;
      at = plan.pages.find((p) => p.key === at!.parentKey)
    ) {
      chain.unshift(at.title);
    }
    return chain.join(" / ");
  };
  const file = {
    formato: MAP_FORMAT,
    instrucciones: esNotionImport.map.instructions,
    paginas: plan.pages
      .filter((p) => !plan.tables.some((t) => t.path === p.key))
      .map((page) => ({
        id: ids.pages.get(page.key),
        ruta: pathOf(page),
        tipo: page.kind === "folder" ? "carpeta" : "pagina",
        bloques: page.blocks.length,
        ...(page.properties.length
          ? {
              propiedades: page.properties
                .slice(0, 12)
                .map((x) => `${x.key}: ${x.value.slice(0, 40)}`),
            }
          : {}),
        inicio: blocksText(page.blocks.slice(0, 4), titles).replace(/\s+/g, " ").slice(0, SNIPPET),
      })),
    tablas: plan.tables.map((table) => ({
      id: ids.tables.get(table.path),
      titulo: table.title,
      columnas: table.columns.slice(0, 30),
      filas: table.rows.length,
    })),
    respuesta: { formato: MAP_FORMAT, ficha: null, inventario: null, descartar: [] },
  };
  return JSON.stringify(file, null, 2);
}

const answerSchema = z.strictObject({
  formato: z.literal(MAP_FORMAT),
  ficha: z.string().nullable().optional(),
  inventario: z
    .strictObject({ tabla: z.string(), columnas: z.record(z.string(), z.string()) })
    .nullable()
    .optional(),
  descartar: z.array(z.string()).max(2000).optional(),
});

export type MapAnswer = {
  /** Clave de la página que es la ficha, si la IA la encontró. */
  fichaKey: string | null;
  inventory: { tablePath: string; columns: Record<string, string> } | null;
  /** Claves de las páginas que se dejan fuera (con todo lo que tienen dentro). */
  discardKeys: string[];
};

export type MapResult = { ok: true; answer: MapAnswer } | { ok: false; error: string };

const fail = (error: string): MapResult => ({ ok: false, error });

/** Lee lo que contestó la IA. Todo error dice qué falló en palabras simples; nada se guarda si algo no cuadra. */
export function parseMapAnswer(text: string, plan: ImportPlan): MapResult {
  const t = esNotionImport.map.errors;
  if (text.trim() === "") return fail(t.empty);
  let json: unknown;
  try {
    json = JSON.parse(text.trim().replace(/^```(?:json)?\s*|\s*```$/g, ""));
  } catch {
    return fail(t.notJson);
  }
  const parsed = answerSchema.safeParse(json);
  if (!parsed.success) return fail(t.shape);
  const ids = mapIds(plan);
  const pageByShort = new Map([...ids.pages].map(([key, id]) => [id, key]));
  const tableByShort = new Map([...ids.tables].map(([path, id]) => [id, path]));
  const answer = parsed.data;

  let fichaKey: string | null = null;
  if (answer.ficha) {
    const key = pageByShort.get(answer.ficha);
    if (!key) return fail(t.unknownId(answer.ficha));
    fichaKey = key;
  }
  const discardKeys: string[] = [];
  for (const id of answer.descartar ?? []) {
    const key = pageByShort.get(id);
    if (!key) return fail(t.unknownId(id));
    discardKeys.push(key);
  }
  if (fichaKey) {
    const inside = new Set([fichaKey, ...descendants(plan, fichaKey).map((p) => p.key)]);
    if (discardKeys.some((key) => inside.has(key))) return fail(t.discardFicha);
    // Dejar fuera una página que contiene a la ficha también la dejaría fuera
    let parent = plan.pages.find((p) => p.key === fichaKey)?.parentKey ?? null;
    while (parent) {
      if (discardKeys.includes(parent)) return fail(t.discardFicha);
      parent = plan.pages.find((p) => p.key === parent)?.parentKey ?? null;
    }
  }
  let inventory: MapAnswer["inventory"] = null;
  if (answer.inventario) {
    const path = tableByShort.get(answer.inventario.tabla);
    if (!path) return fail(t.unknownId(answer.inventario.tabla));
    const table = plan.tables.find((x) => x.path === path)!;
    for (const column of Object.values(answer.inventario.columnas)) {
      if (!table.columns.includes(column)) return fail(t.unknownColumn(column));
    }
    inventory = { tablePath: path, columns: answer.inventario.columnas };
  }
  return { ok: true, answer: { fichaKey, inventory, discardKeys } };
}

/** El plan sin las páginas que la persona dejó fuera (y sin sus subpáginas, ni las fotos que solo ellas usaban). */
export function withoutDiscarded(
  plan: ImportPlan,
  discardKeys: string[],
): { plan: ImportPlan; removed: PageDraft[] } {
  if (discardKeys.length === 0) return { plan, removed: [] };
  const gone = new Set<string>();
  for (const key of discardKeys) {
    gone.add(key);
    for (const child of descendants(plan, key)) gone.add(child.key);
  }
  const pages = plan.pages.filter((p) => !gone.has(p.key));
  const used = new Set(pages.flatMap((p) => p.blocks.map((b) => b.assetPath).filter(Boolean)));
  return {
    plan: {
      ...plan,
      pages,
      tables: plan.tables.filter((t) => !gone.has(t.path)),
      assets: plan.assets.filter((a) => used.has(a.path)),
      review: plan.review.filter((r) => !r.pageKey || !gone.has(r.pageKey)),
    },
    removed: plan.pages.filter((p) => gone.has(p.key)),
  };
}
