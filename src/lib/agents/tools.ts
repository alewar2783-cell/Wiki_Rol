import { z } from "zod";
import { formatDate } from "@/engines/calendar/format";
import type { Calendar } from "@/engines/calendar/types";
import { esAgentTools } from "@/i18n/agent-tools";
import { parseCalendars } from "@/lib/calendar/parse";
import { toRollEntry } from "@/lib/dice/log";
import { blocksToMarkdown, type ExportBlock } from "@/lib/export/markdown";
import { importableFields } from "@/lib/sheets/import/build-file";
import {
  IMPORT_LIMITS,
  newFieldSchema,
  noteSchema,
  objectSchema,
} from "@/lib/sheets/import/format";
import { fieldDisplay, sheetVariables, type SheetField } from "@/lib/sheets/variables";

// Las herramientas que ve la IA conectada (T10b). Cada una llama a UNA función de la base (`ai_…`), que decide qué se puede leer,
// y acá solo se escribe su respuesta en Markdown. Nada de lo que hay en este archivo da permisos.
// Las de proponer (T10c y T10d) tampoco cambian nada: guardan una propuesta que la persona aprueba en la web.

const t = esAgentTools;

/** Lo que tienen todas las respuestas largas: una parte, y desde dónde seguir. */
const slice = z.object({
  items: z.array(z.record(z.string(), z.unknown())),
  next: z.number().nullable(),
});
type Item = z.infer<typeof slice>["items"][number];

const str = (value: unknown) => (typeof value === "string" ? value.trim() : "");
const list = (value: unknown): Item[] => (Array.isArray(value) ? (value as Item[]) : []);
const join = (parts: (string | false | null | undefined)[], separator = "\n") =>
  parts.filter(Boolean).join(separator);

/** Una lista con lo que sobró: lo demasiado largo se avisa, y si hay más se dice cómo pedirlo. */
function render(data: unknown, line: (item: Item) => string, separator = "\n"): string {
  const { items, next } = slice.parse(data);
  const lines = items.map((item) => (item.too_long === true ? t.tooLong : line(item)));
  return join(
    [lines.length === 0 ? t.empty : join(lines, separator), next !== null && t.more(next)],
    "\n\n",
  );
}

const pageRef = (page: unknown): string => {
  if (!page || typeof page !== "object") return "";
  const { id, title } = page as Item;
  return typeof id === "string" ? `[[${str(title)}]] (id ${id})` : "???";
};

const calendarOf = (raw: unknown): Calendar | null => parseCalendars([raw])[0] ?? null;

function dateText(calendar: Calendar | null, day: unknown, precision: unknown): string {
  if (typeof day !== "number") return "";
  if (!calendar) return t.day(day);
  return formatDate(
    calendar,
    day,
    precision === "year" || precision === "month" ? precision : "day",
  );
}

/** El valor de una propiedad: texto, o una fecha del calendario del mundo. */
function valueText(value: unknown, calendar: Calendar | null): string {
  if (value && typeof value === "object") {
    const { day, precision } = value as Item;
    return dateText(calendar, day, precision);
  }
  return str(value);
}

/** Bloques que solo acomodan a otros: no se nombran, y lo de adentro sube un nivel. */
const LAYOUT = new Set(["columns", "column", "grid", "grid_cell", "tabs", "callout"]);
const MARKDOWN = new Set(
  "paragraph heading_1 heading_2 heading_3 bulleted_item numbered_item todo_item quote code table divider image audio map_embed".split(
    " ",
  ),
);

const paragraph = (text: string) => ({
  type: "paragraph",
  content: { rich: { type: "text", text } },
});

/** Los que no tienen forma en Markdown, en una línea de texto. */
function describeBlock(type: string, content: Item): { type: string; content: Item } {
  if (MARKDOWN.has(type)) return { type, content };
  if (type === "toggle") return { type: "paragraph", content };
  const title = str(content.title) || str(content.label);
  const amount = [content.value, content.max].filter((n) => typeof n === "number").join("/");
  const states = list(content.items).map((one) => `${str(one.label)}: ${one.on ? t.yes : t.no}`);
  const text = join([title && `**${title}**`, amount, str(content.expression), ...states], " · ");
  return paragraph(text || (type === "panel" ? "" : `[${type}]`));
}

/** Un párrafo que se puede cambiar lleva al final cómo nombrarlo para proponer un cambio. */
function withRef(content: Item, ref: unknown): Item {
  if (typeof ref !== "string") return content;
  return {
    ...content,
    rich: { content: [content.rich, { type: "text", text: ` ${t.paragraphRef(ref)}` }] },
  };
}

function blocksText(items: Item[]): string {
  const blocks: ExportBlock[] = [];
  const parents: (string | null)[] = []; // el último bloque de cada nivel
  const add = (parent: string | null, block: { type: string; content: Item }) => {
    const id = String(blocks.length).padStart(6, "0");
    blocks.push({ id, position: id, parent_block_id: parent, ...block });
    return id;
  };
  for (const item of items) {
    const depth = typeof item.depth === "number" ? item.depth : 0;
    const parent = (depth > 0 && parents[depth - 1]) || null;
    if (item.too_long === true) {
      add(null, paragraph(t.tooLong));
      continue;
    }
    const note = join([item.unknown === true && t.unknown, item.secret === true && t.secret], " ");
    if (note) add(parent, paragraph(note));
    const type = str(item.type);
    parents[depth] = LAYOUT.has(type)
      ? parent
      : add(parent, describeBlock(type, withRef((item.content ?? {}) as Item, item.ref)));
  }
  return blocksToMarkdown(blocks).replace(/\n{3,}/g, "\n\n");
}

function pageText(data: unknown): string {
  const page = data as Item;
  const { items, next } = slice.parse(data);
  const calendar = calendarOf(page.calendar);
  const properties = items.filter((item) => item.kind === "property");
  return join(
    [
      `# ${str(page.title)}`,
      join([page.unknown === true && t.unknown, page.secret === true && t.secret]),
      join(properties.map((one) => `- ${str(one.label)}: ${valueText(one.value, calendar)}`)),
      blocksText(items.filter((item) => item.kind !== "property")) ||
        (properties.length === 0 && t.empty),
      next !== null && t.more(next),
    ],
    "\n\n",
  );
}

function collectionText(data: unknown): string {
  const { title, calendar: raw } = data as Item;
  if (typeof title !== "string") return render(data, (one) => `- ${str(one.title)} (id ${one.id})`);
  const calendar = calendarOf(raw);
  const entry = (one: Item) => {
    const cells = list(one.cells).map((c) => `${str(c.label)}: ${valueText(c.value, calendar)}`);
    return `- **${str(one.title)}** (id ${one.id})${cells.length > 0 ? ` — ${cells.join(" · ")}` : ""}`;
  };
  return `# ${title}\n\n${render(data, entry)}`;
}

function timelineText(data: unknown): string {
  const { title, calendar: raw } = data as Item;
  if (typeof title !== "string") {
    return render(data, (one) =>
      join([`- ${str(one.title)} (id ${one.id})`, str(one.text)], " — "),
    );
  }
  const calendar = calendarOf(raw);
  const event = (one: Item) => {
    const start = dateText(calendar, one.start, one.precision);
    const end = dateText(calendar, one.end, one.precision);
    return join(
      [
        `- ${end && end !== start ? `${start} a ${end}` : start}: **${str(one.title)}**`,
        str(one.text),
        str(one.playthrough) && t.playthrough(str(one.playthrough)),
        pageRef(one.page) && t.page(pageRef(one.page)),
        one.secret === true && t.secret,
      ],
      " · ",
    );
  };
  return `# ${title}\n\n${render(data, event)}`;
}

const questText = (data: unknown) =>
  render(
    data,
    (one) =>
      join([
        `## ${str(one.title)}`,
        str(one.campaign) && t.campaign(str(one.campaign)),
        ...list(one.states).map(
          (state) =>
            `- ${str(state.playthrough)}: ${t.questStatus[str(state.status)] ?? str(state.status)}`,
        ),
        str(one.requirements) && `${t.requirements}: ${str(one.requirements)}`,
        str(one.rewards) && `${t.rewards}: ${str(one.rewards)}`,
        pageRef(one.page) && t.page(pageRef(one.page)),
      ]),
    "\n\n",
  );

const rollsText = (data: unknown) =>
  render(data, (one) => {
    const roll = toRollEntry({
      id: "",
      created_at: str(one.at),
      session_id: null,
      session_number: null,
      session_title: null,
      player_name: "",
      character_name: null,
      by_gm: false,
      mine: false,
      secret: false,
      visibility: "all",
      source_label: str(one.label) || null,
      expression: str(one.expression) || null,
      original_formula: null,
      modifiers: one.modifiers,
      dice: one.dice,
      offline: one.offline === true,
    });
    return join(
      [
        `- ${str(one.at).slice(0, 16).replace("T", " ")} ${str(one.who) || t.someone}`,
        roll.label,
        str(one.text),
        roll.expression && `${roll.expression}${roll.result ? ` = **${roll.result.total}**` : ""}`,
        ...roll.modifiers,
        roll.offline && t.offline,
        one.undone === true && t.undone,
      ],
      " · ",
    );
  });

function sheetText(data: unknown): string {
  const sheet = data as Item;
  if (Array.isArray(sheet.sheets)) {
    if (sheet.sheets.length === 0) return t.noSheet;
    const which = list(sheet.sheets).map(
      (one) => `- ${str(one.title)}, ${t.playthrough(str(one.playthrough))} (id ${one.id})`,
    );
    return `${t.whichSheet}\n\n${which.join("\n")}`;
  }
  const { items, next } = slice.parse(data);
  const fields = (Array.isArray(sheet.fields) ? sheet.fields : []) as SheetField[];
  const variables = sheetVariables(fields, (sheet.locked as string[] | undefined) ?? []);
  const writable = new Set(importableFields(fields).map((field) => field.id));
  const modules = list(sheet.modules).map((module) => {
    const lines = fields
      .filter((field) => field.moduleId === module.id)
      .flatMap((field) => {
        const shown = fieldDisplay(field, variables);
        // Nunca la fórmula: puede nombrar un campo que la persona no ve
        const text = shown.kind === "value" ? shown.text : "";
        if (!writable.has(field.id)) return text ? [`- ${field.label}: ${text}`] : [];
        return [`- ${field.label}: ${text || t.blank} ${t.fieldRef(field.key, field.kind)}`];
      });
    return lines.length > 0 && `## ${str(module.label)}\n${lines.join("\n")}`;
  });
  const extra = (kind: string, title: string) => {
    const lines = items
      .filter((item) => item.kind === kind)
      .map((one) =>
        join(
          [
            `- **${str(one.title)}**`,
            typeof one.quantity === "number" && one.quantity !== 1 && `×${one.quantity}`,
            one.equipped === true && t.equipped,
            str(one.category),
            str(one.rarity),
            str(one.text),
            str(one.ref) && t.itemRef(str(one.ref)),
          ],
          " · ",
        ),
      );
    return lines.length > 0 && `## ${title}\n${lines.join("\n")}`;
  };
  return join(
    [
      `# ${str(sheet.title)}`,
      sheet.too_long === true && t.tooLong,
      ...modules,
      fields.length > 0 && t.effectsNote,
      extra("item", t.items),
      extra("ability", t.abilities),
      items.some((item) => item.too_long === true) && t.tooLong,
      str(sheet.notes_page) && t.notesPage(str(sheet.notes_page)),
      next !== null && t.more(next),
    ],
    "\n\n",
  );
}

/** Lo que contestó la base a una propuesta: guardada, o por qué no (para que la IA lo corrija). */
function proposalText(data: unknown): string | { error: string } {
  const answer = data as Item;
  if (typeof answer.id === "string") return t.proposed(Number(answer.pending));
  const reason = str(answer.error);
  const lines = list(answer.lines).map(
    (one) => `- ${str(one.name)}: ${t.lineReasons[str(one.reason)] ?? t.lineReasons.formato}`,
  );
  const options = list(answer.options).map((one) =>
    join([`- ${str(one.title)}`, str(one.playthrough), `(id ${one.id})`], " "),
  );
  return {
    error: join([
      t.proposalErrors[reason] ?? t.proposalErrors.invalid,
      str(answer.detail),
      ...lines,
      ...options,
    ]),
  };
}

const summary = z.string().trim().min(1).max(500).describe(t.inputs.summary);
const proposeSheet = z.strictObject({
  resumen: summary,
  ficha: z.guid().optional().describe(t.inputs.sheet),
  valores: z
    .record(z.string(), z.record(z.string(), z.unknown()))
    .optional()
    .describe(t.inputs.values),
  nuevos: z
    .array(newFieldSchema)
    .max(IMPORT_LIMITS.newFields)
    .optional()
    .describe(t.inputs.newFields),
  notas: z.array(noteSchema).max(IMPORT_LIMITS.batchNotes).optional().describe(t.inputs.notes),
  objetos: z
    .array(objectSchema)
    .max(IMPORT_LIMITS.batchObjects)
    .optional()
    .describe(t.inputs.objects),
});
const changes = z
  .array(z.strictObject({ parrafo: z.string().max(40), texto: z.string().max(20_000) }))
  .max(50)
  .optional()
  .describe(t.inputs.changes);
const proposeJournal = z.strictObject({
  resumen: summary,
  capitulo: z.guid().optional().describe(t.inputs.chapter),
  titulo: z.string().trim().min(1).max(200).optional().describe(t.inputs.title),
  texto: z.string().max(20_000).optional().describe(t.inputs.body),
  cambios: changes,
  diario: z.guid().optional().describe(t.inputs.journal),
});
const proposeWiki = z.strictObject({
  resumen: summary,
  pagina: z.guid().optional().describe(t.inputs.page),
  titulo: z.string().trim().min(1).max(200).optional().describe(t.inputs.pageTitle),
  adentro_de: z.guid().optional().describe(t.inputs.parent),
  texto: z.string().max(20_000).optional().describe(t.inputs.pageBody),
  cambios: changes,
});

type Tool = {
  /** La función de la base. Tiene que estar en `ai_allowed_functions()`. */
  rpc: string;
  title: string;
  description: string;
  /** Qué acepta: `id`, `text` y `from` con los nombres que usa la IA. */
  input: { id?: "optional" | "required"; text?: true; from?: true };
  args: (input: { id?: string; text?: string; from?: number }) => Record<string, unknown>;
  /** Las que proponen: su propio esquema, y cómo se manda a la base. */
  propose?: { schema: z.ZodType; args: (input: never) => Record<string, unknown> };
  /** El texto para la IA, o qué tiene que corregir. */
  render: (data: unknown) => string | { error: string };
};

export const agentTools: Record<string, Tool> = {
  estado_de_la_conexion: {
    rpc: "ai_connection_status",
    ...t.tools.status,
    input: {},
    args: () => ({}),
    render: (data) => {
      const status = z
        .object({ world: z.string(), proposes: z.array(z.string()), expires_at: z.string() })
        .parse(data);
      return t.status(status.world, status.proposes, status.expires_at.slice(0, 10));
    },
  },
  buscar: {
    rpc: "ai_search",
    ...t.tools.search,
    input: { text: true },
    args: ({ text }) => ({ p_query: text }),
    render: (data) =>
      render({ next: null, ...(data as object) }, (one) =>
        join([`- [[${str(one.title)}]] (id ${one.id})`, str(one.text)], ": "),
      ),
  },
  ver_indice: {
    rpc: "ai_list_pages",
    ...t.tools.index,
    input: { id: "optional", from: true },
    args: ({ id, from }) => ({ p_folder_id: id ?? null, p_from: from ?? 0 }),
    render: (data) =>
      render(
        data,
        (one) =>
          `- ${str(one.title)} (id ${one.id})${one.has_more === true ? ` — ${t.hasMore}` : ""}`,
      ),
  },
  leer_pagina: {
    rpc: "ai_read_page",
    ...t.tools.page,
    input: { id: "required", from: true },
    args: ({ id, from }) => ({ p_page_id: id, p_from: from ?? 0 }),
    render: pageText,
  },
  ver_colecciones: {
    rpc: "ai_collections",
    ...t.tools.collections,
    input: { id: "optional", from: true },
    args: ({ id, from }) => ({ p_collection_id: id ?? null, p_from: from ?? 0 }),
    render: collectionText,
  },
  ver_linea_de_tiempo: {
    rpc: "ai_timelines",
    ...t.tools.timelines,
    input: { id: "optional", from: true },
    args: ({ id, from }) => ({ p_timeline_id: id ?? null, p_from: from ?? 0 }),
    render: timelineText,
  },
  ver_misiones: {
    rpc: "ai_quests",
    ...t.tools.quests,
    input: { from: true },
    args: ({ from }) => ({ p_from: from ?? 0 }),
    render: questText,
  },
  ver_tiradas: {
    rpc: "ai_rolls",
    ...t.tools.rolls,
    input: {},
    args: () => ({}),
    render: rollsText,
  },
  leer_mi_ficha: {
    rpc: "ai_my_sheet",
    ...t.tools.sheet,
    input: { id: "optional", from: true },
    args: ({ id, from }) => ({ p_sheet_id: id ?? null, p_from: from ?? 0 }),
    render: sheetText,
  },
  leer_mi_diario: {
    rpc: "ai_my_journal",
    ...t.tools.journal,
    input: { from: true },
    args: ({ from }) => ({ p_from: from ?? 0 }),
    render: (data) =>
      render(data, (one) => `- ${str(one.at).slice(0, 10)} ${str(one.title)} (id ${one.id})`),
  },
  proponer_en_mi_ficha: {
    rpc: "ai_propose_sheet",
    ...t.tools.proposeSheet,
    input: {},
    args: () => ({}),
    propose: {
      schema: proposeSheet,
      args: ({ resumen, ficha, ...data }: z.infer<typeof proposeSheet>) => ({
        p_summary: resumen,
        p_data: data,
        p_sheet_id: ficha ?? null,
      }),
    },
    render: proposalText,
  },
  proponer_en_mi_diario: {
    rpc: "ai_propose_journal",
    ...t.tools.proposeJournal,
    input: {},
    args: () => ({}),
    propose: {
      schema: proposeJournal,
      args: (data: z.infer<typeof proposeJournal>) => ({
        p_summary: data.resumen,
        p_text: data.texto ?? null,
        p_page_id: data.capitulo ?? null,
        p_title: data.titulo ?? null,
        p_changes: data.cambios ?? [],
        p_journal_id: data.diario ?? null,
      }),
    },
    render: proposalText,
  },
  proponer_en_la_wiki: {
    rpc: "ai_propose_wiki",
    ...t.tools.proposeWiki,
    input: {},
    args: () => ({}),
    propose: {
      schema: proposeWiki,
      args: (data: z.infer<typeof proposeWiki>) => ({
        p_summary: data.resumen,
        p_text: data.texto ?? null,
        p_page_id: data.pagina ?? null,
        p_title: data.titulo ?? null,
        p_changes: data.cambios ?? [],
        p_parent_id: data.adentro_de ?? null,
      }),
    },
    render: proposalText,
  },
};

/** El esquema de lo que acepta, como lo pide MCP. */
export function inputSchema({ input, propose }: Tool) {
  if (propose) return z.toJSONSchema(propose.schema, { io: "input" });
  const properties = {
    ...(input.id && { id: { type: "string", description: t.inputs.id } }),
    ...(input.text && { texto: { type: "string", maxLength: 200, description: t.inputs.text } }),
    ...(input.from && { desde: { type: "integer", minimum: 0, description: t.inputs.from } }),
  };
  const required = [input.id === "required" && "id", input.text && "texto"].filter(Boolean);
  return {
    type: "object",
    properties,
    ...(required.length > 0 && { required }),
    additionalProperties: false,
  };
}

/** Lo que mandó la IA, revisado. `missing`: un id que no puede existir, que se contesta igual que uno que no existe. */
export function readInput(tool: Tool, raw: unknown) {
  const { input, propose } = tool;
  if (propose) {
    const proposal = propose.schema.safeParse(raw ?? {});
    // Dónde está el error (los nombres los eligió la IA), para que lo corrija
    return proposal.success
      ? { kind: "ok" as const, args: propose.args(proposal.data as never) }
      : { kind: "invalid" as const, at: proposal.error.issues.map((one) => one.path.join(".")) };
  }
  const parsed = z
    .strictObject({
      ...(input.id && { id: input.id === "required" ? z.string() : z.string().nullish() }),
      ...(input.text && { texto: z.string().trim().min(1).max(200) }),
      ...(input.from && { desde: z.number().int().min(0).max(1_000_000).nullish() }),
    })
    .safeParse(raw ?? {});
  if (!parsed.success) return { kind: "invalid" as const };
  const { id, texto, desde } = parsed.data as {
    id?: string | null;
    texto?: string;
    desde?: number | null;
  };
  // guid y no uuid: los ids fijos de los datos de ejemplo no cumplen los bits de versión
  if (id && !z.guid().safeParse(id).success) return { kind: "missing" as const };
  return {
    kind: "ok" as const,
    args: tool.args({ id: id || undefined, text: texto, from: desde ?? undefined }),
  };
}
