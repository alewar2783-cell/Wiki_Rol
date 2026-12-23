import { armarFicha } from "@/lib/obsidian-import/ficha.mjs";
import { claveCampo, normalizar } from "@/lib/obsidian-import/texto.mjs";
import { type AbilityDraft, abilitiesFromMarkdown } from "@/lib/import-tree/abilities";
import { flattenFolders } from "@/lib/import-tree/flatten";
import { flattenRoot } from "./plan";
import type { ImportPlan, PageDraft, TableDraft } from "./types";

// De lo que se leyó de Notion a LA FICHA: estadísticas, dinero, datos básicos, habilidades e inventario.
// Todo mecánico (sin IA): se reconocen por el título de la página, como las nombra Notion. La IA del
// jugador solo ayuda en lo dudoso (ver map.ts); la ficha se llena igual sin ella.

export type SheetItemDraft = {
  name: string;
  quantity: number;
  types: string[];
  rarity: string | null;
  equipped: boolean;
  uses: number | null;
  description: string;
};

export type SheetPlan = {
  /** El archivo para la pantalla de importar la ficha (`wikirol-ficha/1`), o null si no hay nada que pasar. */
  file: Record<string, unknown> | null;
  summary: { values: number; created: number; notes: number } | null;
  items: SheetItemDraft[];
  /** Las habilidades de la página de habilidades, para el módulo de habilidades de la ficha. */
  abilities: AbilityDraft[];
  /** Los renglones de «Notas»: van a los recordatorios de la ficha. */
  reminders: string[];
  /** Cuántas filas del inventario eran la plantilla vacía de Notion («Nuevo objeto»). */
  templateRows: number;
  /** Las páginas que se leyeron para armar la ficha (siguen existiendo como páginas). */
  sourceTitles: string[];
};

const titleIs = (page: PageDraft, ...names: string[]) =>
  page.kind === "page" && page.source !== undefined && names.includes(normalizar(page.title));

/**
 * Los chips de la portada de Notion («**TITULO:**» y el valor en la línea de abajo, entre comillas) pasan a
 * «**TITULO:** valor» en una sola línea, que es lo que lee el armador de la ficha.
 */
function joinChipValues(text: string): string {
  return text.replace(
    /^(\*\*[^*\n:]{1,30}:\*\*)[ \t|]*\n+[ \t]*([^\n*#>![<|\-][^\n]*)$/gm,
    (_all, label: string, value: string) =>
      `${label} ${value.replace(/^[”“"«]+|[”“"»]+$/g, "").trim()}`,
  );
}

/** «> Platino» + un recuadro con el número (así exporta Notion el dinero) → «Platino: 0». */
function economyLines(source: string): string {
  const lines: string[] = [];
  const re = />\s*([^\n>]{1,40})\n(?:>\s*\n)?\s*<aside>([\s\S]*?)<\/aside>/g;
  for (const match of source.matchAll(re)) {
    const value = match[2]!
      .split("\n")
      .map((l) => l.trim())
      .filter((l) => l !== "" && !l.startsWith("<"))
      .pop();
    if (value) lines.push(`${match[1]!.trim()}: ${value}`);
  }
  return lines.join("\n");
}

const YES = /^(si|sí|yes|true|x|✓|✔|1)$/i;
const TEMPLATE_NAME = /^(nuev[oa]s?\b|new\b|sin titulo|untitled)/;

/** Las filas del inventario: la tabla con «Objeto» (o «Nombre») y «Cantidad». */
export function inventoryItems(tables: TableDraft[]): {
  items: SheetItemDraft[];
  templateRows: number;
} {
  const items: SheetItemDraft[] = [];
  let templateRows = 0;
  for (const table of tables) {
    const columns = table.columns.map((c) => normalizar(c));
    const name = columns.findIndex((c) => ["objeto", "nombre", "item", "articulo"].includes(c));
    const quantity = columns.indexOf("cantidad");
    if (name < 0 || quantity < 0) continue;
    const at = (names: string[]) => columns.findIndex((c) => names.includes(c));
    const typeCol = at(["tipo", "tipos"]);
    const rarityCol = at(["rareza"]);
    const equippedCol = at(["equipado"]);
    const usesCol = at(["usos"]);
    const descCol = at(["descripcion", "efectos", "efecto"]);
    for (const row of table.rows) {
      const cell = (i: number) => (i >= 0 ? (row[i] ?? "").trim() : "");
      const title = cell(name);
      if (title === "") continue;
      const otherData = [typeCol, rarityCol, usesCol, descCol].some((i) => cell(i) !== "");
      if (TEMPLATE_NAME.test(normalizar(title)) && !otherData && !YES.test(cell(equippedCol))) {
        templateRows++;
        continue;
      }
      const qty = Number(cell(quantity).replace(",", "."));
      const uses = Number(cell(usesCol));
      items.push({
        name: title.slice(0, 120),
        quantity: Number.isInteger(qty) && qty >= 0 && qty <= 1_000_000 ? qty : 1,
        types: cell(typeCol)
          .split(",")
          .map((t) => t.trim().slice(0, 60))
          .filter(Boolean)
          .slice(0, 40),
        rarity: cell(rarityCol).slice(0, 60) || null,
        equipped: YES.test(cell(equippedCol)),
        uses: cell(usesCol) !== "" && Number.isInteger(uses) && uses >= 0 ? uses : null,
        description: cell(descCol).slice(0, 2000),
      });
    }
  }
  return { items, templateRows };
}

/** Las habilidades: la página de habilidades y todas las que cuelgan de ella, cada título con texto es una. */
/** Un texto sin las líneas de fotos (la foto viaja con la página) y con los datos sueltos de las etiquetas unidos. */
function textWithoutImages(text: string): string {
  return joinChipValues(
    text.replace(/^\s*!\[[^\]]*\]\([^)]*\)\s*$/gm, "").replace(/<img\b[^>]*>/gi, ""),
  );
}

function skillAbilities(plan: ImportPlan, root: PageDraft): AbilityDraft[] {
  const out: AbilityDraft[] = [];
  const visit = (page: PageDraft, fallback: string | null) => {
    if (page.source)
      out.push(...abilitiesFromMarkdown(textWithoutImages(page.source), page.title, fallback));
    for (const child of plan.pages.filter((p) => p.parentKey === page.key && p.kind === "page")) {
      visit(child, child.title);
    }
  };
  visit(root, null);
  return out;
}

export function buildSheetPlan(plan: ImportPlan, sheetId: string): SheetPlan {
  const roots = plan.pages.filter((p) => p.parentKey === null && p.kind === "page" && p.source);
  const find = (...names: string[]) => plan.pages.find((p) => titleIs(p, ...names));
  const principal = roots.length === 1 ? roots[0]! : null;
  const stats = find("estadisticas");
  const basic = find("informacion basica");
  const inventory = find("inventario");
  const skills = find("habilidades y rasgos", "habilidades");
  const found = inventoryItems(plan.tables);
  const items = found.items;
  // Un inventario que solo tenía la plantilla ya se descartó como tabla: cuenta igual
  const templateRows =
    found.templateRows +
    plan.review.filter((r) => r.kind === "plantilla" && normalizar(r.detail ?? "") === "inventario")
      .length;

  // Una foto no es un valor de campo: se quita la línea de la imagen (la foto viaja con la página)
  const noImages = (text: string | undefined) =>
    text === undefined ? null : textWithoutImages(text);
  const sources = {
    principal: noImages(principal?.source),
    estadisticas: noImages(stats?.source),
    basica: noImages(basic?.source),
    inventario: inventory?.source ? economyLines(inventory.source) : null,
  };
  const abilities = skills ? skillAbilities(plan, skills) : [];
  const empty: SheetPlan = {
    file: null,
    summary: null,
    items,
    abilities,
    reminders: [],
    templateRows,
    sourceTitles: [],
  };
  if (!stats && !basic && !inventory && !skills) return empty;

  const built = armarFicha(sources, { fichaId: sheetId }) as unknown as {
    archivo: {
      formato: string;
      ficha_id: string;
      valores: Record<string, unknown>;
      nuevos: { nombre: string; modulo?: string }[];
      notas: { titulo: string; texto: string }[];
    };
    recordatorios: string[];
    resumen: { valores: number; nuevos: number; notas: number };
  };
  const notes = [...built.archivo.notas];
  if (built.resumen.valores === 0 && built.archivo.nuevos.length === 0 && notes.length === 0) {
    return { ...empty, reminders: built.recordatorios };
  }
  const file = {
    formato: built.archivo.formato,
    ficha_id: sheetId,
    valores: built.archivo.valores,
    // El formato público no lleva «modulo»; el «ref» hace que repetir no duplique campos
    nuevos: built.archivo.nuevos.map((field) => {
      const rest = { ...field };
      delete rest.modulo;
      return { ref: `notion_${claveCampo(rest.nombre)}`, ...rest };
    }),
    notas: notes.slice(0, 190),
  };
  return {
    file,
    summary: {
      values: built.resumen.valores,
      created: file.nuevos.length,
      notes: file.notas.length,
    },
    items,
    abilities,
    reminders: built.recordatorios,
    templateRows,
    sourceTitles: [stats, basic, inventory, skills]
      .filter((p): p is PageDraft => Boolean(p))
      .map((p) => p.title),
  };
}

/** Lo mismo que arma Obsidian para su pantalla: el plan de páginas, los objetos y el archivo de la ficha. */
export type NotionSheetPlan = {
  plan: ImportPlan;
  items: (SheetItemDraft & { ops: Record<string, unknown>[] })[];
  abilities: AbilityDraft[];
  ficha: Record<string, unknown> | null;
  fichaSummary: { values: number; created: number; notes: number } | null;
  reminders: string[];
  boards: never[];
  templateRows: number;
};

export function buildNotionSheetPlan(plan: ImportPlan, sheetId: string): NotionSheetPlan {
  const sheet = buildSheetPlan(plan, sheetId);
  return {
    plan: (() => {
      const flat = flattenRoot(plan);
      return { ...flat, pages: flattenFolders(flat.pages).pages };
    })(),
    items: sheet.items.map((item) => ({ ...item, ops: [] })),
    abilities: sheet.abilities,
    ficha: sheet.file,
    fichaSummary: sheet.summary,
    reminders: sheet.reminders,
    boards: [],
    templateRows: sheet.templateRows,
  };
}
