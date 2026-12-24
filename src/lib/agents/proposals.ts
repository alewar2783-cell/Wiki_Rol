import { z } from "zod";
import { esProposals as t } from "@/i18n/proposals";
import { esSheetImport } from "@/i18n/sheet-import";
import { describeValue, diffObject, listObject } from "@/lib/sheets/import/describe";
import { pickNew, pickNote, pickObject, pickValue, planSchema } from "@/lib/sheets/import/plan";

// Lo que muestra la revisión de una propuesta (T10c). El «antes» es lo que hay HOY y el «después» sale de lo que se va a
// aplicar: nunca del resumen que escribió la IA. Nada se recorta. La base vuelve a comprobar todo al aprobar.

const texts = { yes: esSheetImport.yes, no: esSheetImport.no, empty: t.empty_value };
const full = Number.POSITIVE_INFINITY;
const object = z.record(z.string(), z.unknown());

const base = z.object({
  id: z.string(),
  status: z.enum(["pending", "approved", "partially_approved", "rejected"]),
  target: z.enum(["sheet", "journal", "wiki"]),
  summary: z.string(),
  connection: z.string(),
  created_at: z.string(),
  reviewed_at: z.string().nullable(),
  sheet_id: z.string().nullable(),
  page_id: z.string().nullable(),
  title: z.string().nullable(),
  /** Una página nueva de la wiki: dónde va, y si ya hay otra con ese nombre. */
  folder: z.string().nullable(),
  title_taken: z.boolean(),
  /** La página que cambia la leen los jugadores. */
  players_read: z.boolean(),
  verified: z.boolean(),
  undone: z.boolean(),
  undoable: z.boolean(),
  ops: z.unknown(),
  seen: object.nullable(),
  plan: z.unknown(),
  paragraphs: z.unknown(),
});
export const proposalsSchema = z.array(base);
export type Proposal = z.infer<typeof base>;

const sheetOps = z.object({
  notas: z.array(z.object({ titulo: z.string().nullish(), texto: z.string() })),
  objetos: z.array(
    z.object({ cuerpo: z.string().nullish(), habilidades: z.array(z.string()).nullish() }),
  ),
});
const textOps = z.object({
  title: z.string().optional(),
  text: z.string().optional(),
  changes: z.array(z.object({ id: z.string(), text: z.string() })),
});
const paragraphs = z.record(
  z.string(),
  z.object({
    text: z.string(),
    changed: z.boolean(),
    shared: z.boolean(),
    hidden: z.boolean(),
    nested: z.boolean(),
    /** Páginas ocultas que el texto nuevo nombra a la vista de los jugadores. */
    names: z.array(z.string()).nullable(),
    formatted: z.boolean().nullable(),
  }),
);

export type ReviewLine = {
  /** Cómo se la nombra al aprobar. */
  pick: string;
  name: string;
  /** null: no había nada antes. */
  before: string | null;
  after: string | null;
  /** Lo que cambia de un objeto, una cosa por línea. */
  details: string[];
  notes: string[];
  /** Por qué no se puede aprobar, o null si se puede. */
  blocked: string | null;
  /** Dejaría a la vista un nombre oculto: viene sin marcar. */
  risky: boolean;
  /** Cuántas letras de las que hay hoy desaparecen. */
  lost: number;
};

/** Las letras de las palabras que están antes y no después. Mover un texto no cuenta; reescribirlo entero, sí. */
export function lostText(before: string, after: string): number {
  const left = new Map<string, number>();
  for (const word of after.split(/\s+/)) left.set(word, (left.get(word) ?? 0) + 1);
  let lost = 0;
  for (const word of before.split(/\s+/)) {
    const count = left.get(word) ?? 0;
    if (count > 0) left.set(word, count - 1);
    else lost += word.length;
  }
  return lost;
}

/** ¿Lleva la advertencia? Desde unas 60 palabras borradas, o tres párrafos enteros. */
export const removesALot = (lines: ReviewLine[]) =>
  lines.reduce((sum, line) => sum + line.lost, 0) >= 300 ||
  lines.filter((line) => line.after === "" && line.lost > 0).length >= 3;

type Value = Record<string, unknown> | undefined;
/** Un valor entero. Sin nada cargado dice «vacío», también en un número. */
const show = (kind: string | undefined, value: Value) =>
  value && Object.keys(value).length > 0 ? describeValue(kind, value, texts, full) : texts.empty;
const itemDetails = (before: Value, after: Value) =>
  before
    ? diffObject(before, after, esSheetImport.objectLabels, texts, full)
    : listObject(after, esSheetImport.objectLabels, texts);

const line = (pick: string, name: string, rest: Partial<ReviewLine> = {}): ReviewLine => ({
  pick,
  name,
  before: null,
  after: null,
  details: [],
  notes: [],
  blocked: null,
  risky: false,
  lost: 0,
  ...rest,
});

/** El motivo por el que una línea de la ficha ya no se aplica. Las dos partes son jsonb: mismo orden de claves. */
function sheetBlock(state: string, seen: unknown, actual: unknown): string | null {
  if (state === "igual") return t.blocked.same;
  if (state !== "entra" && state !== "pisa") return t.blocked.gone;
  return JSON.stringify(seen) === JSON.stringify(actual) ? null : t.blocked.changed;
}

const textOf = (value: Record<string, unknown> | undefined, key: string) =>
  typeof value?.[key] === "string" ? value[key] : "";

function sheetLines(proposal: Proposal): ReviewLine[] {
  const plan = planSchema.parse(proposal.plan);
  const ops = sheetOps.parse(proposal.ops);
  const seen = proposal.seen ?? {};
  return [
    ...plan.valores.map((one) =>
      line(pickValue(one.clave), one.nombre ?? one.clave, {
        before: one.actual ? show(one.tipo, one.actual) : null,
        after: one.nuevo ? show(one.tipo, one.nuevo) : null,
        blocked: sheetBlock(one.estado, seen[one.clave], one.actual),
        lost: lostText(textOf(one.actual, "text"), textOf(one.nuevo, "text")),
      }),
    ),
    ...plan.nuevos.map((one) =>
      line(pickNew(one.indice), one.nombre ?? t.newField, {
        before: one.campo_id && one.actual ? show(one.tipo, one.actual) : null,
        after: one.nuevo ? show(one.tipo, one.nuevo) : null,
        notes: one.campo_id ? [] : [t.newField],
        blocked: sheetBlock(
          one.estado,
          one.campo_id && one.clave ? seen[one.clave] : undefined,
          one.campo_id ? one.actual : undefined,
        ),
        lost: one.campo_id ? lostText(textOf(one.actual, "text"), textOf(one.nuevo, "text")) : 0,
      }),
    ),
    ...plan.objetos.map((one) => {
      const item = ops.objetos[one.indice];
      return line(pickObject(one.indice), one.nombre ?? "", {
        details: itemDetails(one.item_id ? one.actual : undefined, one.nuevo),
        after: one.cuerpo
          ? [
              item?.cuerpo,
              item?.habilidades?.length && `${t.objectAbilities}: ${item.habilidades.join(", ")}`,
            ]
              .filter(Boolean)
              .join("\n\n")
          : null,
        notes: (one.item_id ? [] : [t.newItem]).concat(
          (one.avisos ?? []).flatMap(
            (notice) =>
              (esSheetImport.objectNotices as Record<string, string | undefined>)[notice] ?? [],
          ),
        ),
        blocked: sheetBlock(
          one.estado,
          one.item_id ? seen[`objeto:${one.ref}`] : undefined,
          one.item_id ? one.actual : undefined,
        ),
        lost: one.item_id
          ? lostText(textOf(one.actual, "efectos"), textOf(one.nuevo, "efectos"))
          : 0,
      });
    }),
    ...plan.notas.map((one) =>
      line(pickNote(one.indice), ops.notas[one.indice]?.titulo || t.note, {
        after: ops.notas[one.indice]?.texto ?? "",
        blocked: one.estado === "entra" ? null : t.blocked.gone,
      }),
    ),
  ];
}

/** El diario y la wiki: párrafos que cambian y texto nuevo. */
function textLines(proposal: Proposal): ReviewLine[] {
  const wiki = proposal.target === "wiki";
  const ops = textOps.parse(proposal.ops);
  const now = paragraphs.parse(proposal.paragraphs ?? {});
  return [
    ...ops.changes.map((change, index) => {
      const current = now[change.id];
      return line(`c:${change.id}`, t.paragraph(index + 1), {
        before: current?.text ?? null,
        after: change.text,
        notes: [
          current?.shared && t.shared,
          current?.hidden && t.hiddenParagraph,
          current?.names?.length && t.namesHidden(current.names.join("», «")),
          current?.formatted && t.formatted,
        ].filter((note) => typeof note === "string"),
        blocked: !current
          ? t.blocked.gone
          : current.changed
            ? t.blocked.changed
            : change.text === "" && current.nested
              ? t.blocked.nested
              : null,
        risky: !!current?.names?.length,
        lost: lostText(current?.text ?? "", change.text),
      });
    }),
    ...(ops.text
      ? [
          line("text", newTextName(wiki, ops.title), {
            after: ops.text,
            notes: wiki
              ? [
                  proposal.folder && t.inside(proposal.folder),
                  proposal.title_taken && t.titleTaken,
                  t.bornHidden,
                ].filter((note) => typeof note === "string")
              : [],
          }),
        ]
      : []),
  ];
}

function newTextName(wiki: boolean, title: string | undefined) {
  if (title) return wiki ? t.newPage(title) : t.newChapter(title);
  return wiki ? t.appendPage : t.append;
}

export const reviewLines = (proposal: Proposal) =>
  proposal.target === "sheet" ? sheetLines(proposal) : textLines(proposal);

/** Los cambios de una IA en una ficha, ya aprobados, como los ve el GM. */
export const sheetChangesSchema = z.array(
  z.object({
    id: z.string(),
    sheet_id: z.string(),
    title: z.string(),
    connection: z.string(),
    reviewed_at: z.string(),
    verified: z.boolean(),
    undone: z.boolean(),
    undoable: z.boolean(),
    fields: z.array(
      z.object({ label: z.string(), kind: z.string(), before: object.nullable(), after: object }),
    ),
    items: z.array(z.object({ antes: object.optional(), despues: object })),
    notes: z.array(z.string()),
  }),
);
export type SheetChange = z.infer<typeof sheetChangesSchema>[number];

export function changeLines(change: SheetChange): ReviewLine[] {
  return [
    ...change.fields.map((field, index) =>
      line(`f${index}`, field.label, {
        before: field.before && show(field.kind, field.before),
        after: show(field.kind, field.after),
        notes: field.before ? [] : [t.newField],
      }),
    ),
    ...change.items.map((item, index) =>
      line(`o${index}`, textOf(item.despues, "nombre"), {
        details: itemDetails(item.antes, item.despues),
        notes: item.antes ? [] : [t.newItem],
      }),
    ),
    ...(change.notes.length > 0 ? [line("t", t.notes, { after: change.notes.join("\n") })] : []),
  ];
}
