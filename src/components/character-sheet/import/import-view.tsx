import type { ReactNode } from "react";
import { esSheetImport } from "@/i18n/sheet-import";
import { describeObject, describeValue, diffObject } from "@/lib/sheets/import/describe";
import {
  type Picks,
  pickNew,
  pickNote,
  pickObject,
  pickValue,
  type Plan,
  type PlanNewLine,
  type PlanObjectLine,
  type PlanValueLine,
} from "@/lib/sheets/import/plan";
import type { ImportHistoryItem } from "@/server/actions/sheet-import";

// La pantalla de importación, sin estado propio: recibe todo y avisa con funciones. Así se prueba con
// `renderToStaticMarkup` (el proyecto no usa Testing Library).

const t = esSheetImport;
const texts = { yes: t.yes, no: t.no, empty: t.empty };
const button =
  "border-wiki-border rounded-wiki hover:bg-wiki-hover flex min-h-11 items-center justify-center gap-2 border px-3 text-sm disabled:opacity-50";
const primary = `${button} bg-wiki-accent border-wiki-accent text-white`;

/** Una línea dudosa (de la IA o de la base) que se puede pasar a Notas o dejar fuera. */
export type ReviewItem = { id: string; name: string; reason: string; raw: unknown };

export type ImportViewProps = {
  text: string;
  error: string | null;
  busy: "preview" | "import" | "undo" | null;
  /** null = todavía no hay vista previa. */
  batch: { at: number; total: number; name: string | null } | null;
  plan: Plan | null;
  picks: Picks;
  review: ReviewItem[];
  reviewPicks: ReadonlySet<string>;
  /** Con la ficha ya importada: lo que pasó en la tanda. */
  result: { fields: number; created: number; notes: number; objects?: number } | null;
  /** La tanda que queda por revisar después de una importada. */
  hasNext: boolean;
  history: ImportHistoryItem[];
  undone: boolean;
  onText: (text: string) => void;
  onFile: (file: File) => void;
  onPreview: () => void;
  onClear: () => void;
  onTogglePick: (id: string) => void;
  onToggleReview: (id: string) => void;
  onApply: () => void;
  onNext: () => void;
  onUndo: (id: string) => void;
  /** Cuántas filas de cada grupo se muestran (las listas grandes no se cuelgan en el celular). */
  visible: Record<string, number>;
  onMore: (group: string) => void;
};

const PAGE = 30;

function Row({
  checked,
  onToggle,
  name,
  children,
  note,
}: {
  checked: boolean | null;
  onToggle?: () => void;
  name: string;
  children?: ReactNode;
  note?: string;
}) {
  return (
    <li className="border-wiki-border flex items-start gap-2 border-b py-2 last:border-b-0">
      {checked !== null && (
        <input
          type="checkbox"
          checked={checked}
          onChange={onToggle}
          aria-label={name}
          className="mt-1 size-5 shrink-0"
        />
      )}
      <div className="min-w-0 flex-1 text-sm">
        <p className="font-medium break-words">{name}</p>
        {children}
        {note && <p className="text-wiki-warning text-xs">{note}</p>}
      </div>
    </li>
  );
}

function Change({
  kind,
  before,
  after,
}: {
  kind: string | undefined;
  before: Record<string, unknown> | undefined;
  after: Record<string, unknown> | undefined;
}) {
  return (
    <p className="text-wiki-muted flex flex-wrap items-baseline gap-x-2 text-xs break-words">
      {before && (
        <span>
          {t.now}: <span className="text-wiki-text">{describeValue(kind, before, texts)}</span>
        </span>
      )}
      <span>
        {t.willBe}: <span className="text-wiki-text">{describeValue(kind, after, texts)}</span>
      </span>
    </p>
  );
}

function Group({
  id,
  title,
  hint,
  count,
  children,
  more,
  onMore,
}: {
  id: string;
  title: string;
  hint?: string;
  count: number;
  children: ReactNode;
  more: number;
  onMore: () => void;
}) {
  if (count === 0) return null;
  return (
    <section aria-labelledby={`imp-${id}`} className="flex flex-col gap-1">
      <h3 id={`imp-${id}`} className="text-sm font-semibold">
        {title} <span className="text-wiki-muted font-normal">({count})</span>
      </h3>
      {hint && <p className="text-wiki-muted text-xs">{hint}</p>}
      <ul className="border-wiki-border rounded-wiki border px-3">{children}</ul>
      {more > 0 && (
        <button type="button" onClick={onMore} className={button}>
          {t.showMore(Math.min(more, PAGE))}
        </button>
      )}
    </section>
  );
}

const slice = <T,>(list: T[], shown: number) => list.slice(0, shown);

export function ImportView(props: ImportViewProps) {
  const { plan, picks, visible } = props;
  const shown = (group: string) => visible[group] ?? PAGE;
  const busy = props.busy !== null;
  const valuesEnter = plan?.valores.filter((line) => line.estado === "entra") ?? [];
  const valuesReplace = plan?.valores.filter((line) => line.estado === "pisa") ?? [];
  const valuesSame = plan?.valores.filter((line) => line.estado === "igual") ?? [];
  const newCreated = plan?.nuevos.filter((line) => line.estado === "entra" && !line.campo_id) ?? [];
  const newUpdated =
    plan?.nuevos.filter(
      (line) => (line.estado === "entra" || line.estado === "pisa") && line.campo_id,
    ) ?? [];
  const notes = plan?.notas.filter((line) => line.estado === "entra") ?? [];
  const objectsNew = plan?.objetos.filter((line) => line.estado === "entra" && !line.item_id) ?? [];
  const objectsUpdated =
    plan?.objetos.filter(
      (line) => (line.estado === "entra" || line.estado === "pisa") && line.item_id,
    ) ?? [];
  const chosen =
    valuesEnter.filter((line) => picks.has(pickValue(line.clave))).length +
    valuesReplace.filter((line) => picks.has(pickValue(line.clave))).length +
    newCreated.filter((line) => picks.has(pickNew(line.indice))).length +
    newUpdated.filter((line) => picks.has(pickNew(line.indice))).length +
    notes.filter((line) => picks.has(pickNote(line.indice))).length +
    objectsNew.filter((line) => picks.has(pickObject(line.indice))).length +
    objectsUpdated.filter((line) => picks.has(pickObject(line.indice))).length +
    props.review.filter((item) => props.reviewPicks.has(item.id)).length;
  const valueRow = (line: PlanValueLine) => (
    <Row
      key={line.clave}
      checked={picks.has(pickValue(line.clave))}
      onToggle={() => props.onTogglePick(pickValue(line.clave))}
      name={line.nombre ?? line.clave}
    >
      <Change kind={line.tipo} before={line.actual} after={line.nuevo} />
    </Row>
  );
  const newRow = (line: PlanNewLine) => (
    <Row
      key={line.indice}
      checked={picks.has(pickNew(line.indice))}
      onToggle={() => props.onTogglePick(pickNew(line.indice))}
      name={line.nombre ?? ""}
      note={line.nombre_repetido ? t.repeatedName : undefined}
    >
      <Change
        kind={line.tipo}
        before={line.campo_id ? line.actual : undefined}
        after={line.nuevo}
      />
    </Row>
  );

  const objectRow = (line: PlanObjectLine) => {
    const summary = line.item_id
      ? diffObject(line.actual, line.nuevo, t.objectLabels, texts)
      : [describeObject(line.nuevo, t)];
    return (
      <Row
        key={line.indice}
        checked={picks.has(pickObject(line.indice))}
        onToggle={() => props.onTogglePick(pickObject(line.indice))}
        name={line.nombre ?? ""}
        note={
          (line.avisos ?? [])
            .map((notice) => t.objectNotices[notice as keyof typeof t.objectNotices])
            .filter(Boolean)
            .join(" ") || undefined
        }
      >
        {summary.filter(Boolean).map((text) => (
          <p key={text} className="text-wiki-muted text-xs break-words">
            {text}
          </p>
        ))}
      </Row>
    );
  };

  return (
    <div className="flex flex-col gap-4">
      <p className="text-wiki-muted text-sm">{t.intro}</p>

      {!plan && !props.result && (
        <section className="flex flex-col gap-2">
          <label htmlFor="import-text" className="text-sm font-semibold">
            {t.pasteLabel}
          </label>
          <textarea
            id="import-text"
            value={props.text}
            onChange={(event) => props.onText(event.target.value)}
            placeholder={t.pastePlaceholder}
            rows={8}
            spellCheck={false}
            className="border-wiki-border bg-wiki-bg rounded-wiki min-h-40 w-full border p-2 font-mono text-xs"
          />
          <div className="flex flex-wrap gap-2">
            <label className={`${button} cursor-pointer`}>
              {t.upload}
              <input
                type="file"
                accept=".json,.txt,.md,.docx,.zip,application/json,text/plain,application/zip,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                className="sr-only"
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  if (file) props.onFile(file);
                  event.target.value = "";
                }}
              />
            </label>
            <button
              type="button"
              onClick={props.onPreview}
              disabled={busy || props.text.trim() === ""}
              className={primary}
            >
              {props.busy === "preview" ? t.working : t.preview}
            </button>
          </div>
        </section>
      )}

      <p role="alert" className="text-wiki-danger text-sm empty:hidden">
        {props.error ?? ""}
      </p>

      {props.result && (
        <section aria-label={t.title} className="flex flex-col gap-2">
          <p role="status" className="text-wiki-success text-sm font-medium">
            {props.result.fields +
              props.result.created +
              props.result.notes +
              (props.result.objects ?? 0) ===
            0
              ? t.doneNothing
              : t.done(
                  props.result.fields,
                  props.result.created,
                  props.result.notes,
                  props.result.objects ?? 0,
                )}
          </p>
          <div className="flex flex-wrap gap-2">
            {props.hasNext ? (
              <button type="button" onClick={props.onNext} disabled={busy} className={primary}>
                {props.batch ? t.next(props.batch.at + 2, props.batch.total) : t.next(2, 2)}
              </button>
            ) : (
              <>
                <p className="text-wiki-muted self-center text-sm">{t.finished}</p>
                <button type="button" onClick={props.onClear} className={button}>
                  {t.startAnother}
                </button>
              </>
            )}
          </div>
        </section>
      )}

      {plan && props.batch && !props.result && (
        <>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm font-semibold">
              {t.batchOf(props.batch.at + 1, props.batch.total)}
              {props.batch.name && (
                <span className="text-wiki-muted font-normal">
                  {" "}
                  {t.batchName(props.batch.name)}
                </span>
              )}
            </p>
            <button type="button" onClick={props.onClear} className={button}>
              {t.clear}
            </button>
          </div>
          {props.batch.total > 1 && <p className="text-wiki-muted text-xs">{t.batchHint}</p>}

          <Group
            id="enters"
            title={t.groups.enters}
            hint={t.groups.entersHint}
            count={valuesEnter.length}
            more={valuesEnter.length - shown("enters")}
            onMore={() => props.onMore("enters")}
          >
            {slice(valuesEnter, shown("enters")).map(valueRow)}
          </Group>
          <Group
            id="replaces"
            title={t.groups.replaces}
            hint={t.groups.replacesHint}
            count={valuesReplace.length}
            more={valuesReplace.length - shown("replaces")}
            onMore={() => props.onMore("replaces")}
          >
            {slice(valuesReplace, shown("replaces")).map(valueRow)}
          </Group>
          <Group
            id="created"
            title={t.groups.created}
            hint={t.groups.createdHint}
            count={newCreated.length}
            more={newCreated.length - shown("created")}
            onMore={() => props.onMore("created")}
          >
            {slice(newCreated, shown("created")).map(newRow)}
          </Group>
          <Group
            id="updated"
            title={t.groups.updated}
            count={newUpdated.length}
            more={newUpdated.length - shown("updated")}
            onMore={() => props.onMore("updated")}
          >
            {slice(newUpdated, shown("updated")).map(newRow)}
          </Group>
          <Group
            id="objects"
            title={t.groups.objects}
            hint={t.groups.objectsHint}
            count={objectsNew.length}
            more={objectsNew.length - shown("objects")}
            onMore={() => props.onMore("objects")}
          >
            {slice(objectsNew, shown("objects")).map(objectRow)}
          </Group>
          <Group
            id="objects-updated"
            title={t.groups.objectsUpdated}
            hint={t.groups.objectsUpdatedHint}
            count={objectsUpdated.length}
            more={objectsUpdated.length - shown("objects-updated")}
            onMore={() => props.onMore("objects-updated")}
          >
            {slice(objectsUpdated, shown("objects-updated")).map(objectRow)}
          </Group>
          <Group
            id="notes"
            title={t.groups.notes}
            hint={t.groups.notesHint}
            count={notes.length}
            more={notes.length - shown("notes")}
            onMore={() => props.onMore("notes")}
          >
            {slice(notes, shown("notes")).map((line) => (
              <Row
                key={line.indice}
                checked={picks.has(pickNote(line.indice))}
                onToggle={() => props.onTogglePick(pickNote(line.indice))}
                name={line.titulo || esSheetImport.groups.notes}
              />
            ))}
          </Group>
          <Group
            id="review"
            title={t.groups.review}
            hint={t.groups.reviewHint}
            count={props.review.length}
            more={props.review.length - shown("review")}
            onMore={() => props.onMore("review")}
          >
            {slice(props.review, shown("review")).map((item) => (
              <Row
                key={item.id}
                checked={props.reviewPicks.has(item.id)}
                onToggle={() => props.onToggleReview(item.id)}
                name={`${t.asNote}: ${item.name}`}
                note={item.reason}
              />
            ))}
          </Group>
          <Group
            id="same"
            title={t.groups.same}
            hint={t.groups.sameHint}
            count={valuesSame.length}
            more={valuesSame.length - shown("same")}
            onMore={() => props.onMore("same")}
          >
            {slice(valuesSame, shown("same")).map((line) => (
              <Row key={line.clave} checked={null} name={line.nombre ?? line.clave}>
                <Change kind={line.tipo} before={undefined} after={line.nuevo} />
              </Row>
            ))}
          </Group>

          {chosen === 0 && <p className="text-wiki-muted text-sm">{t.nothing}</p>}
          <div className="bg-wiki-panel border-wiki-border sticky bottom-0 -mx-1 flex flex-wrap gap-2 border-t p-2">
            <button
              type="button"
              onClick={props.onApply}
              disabled={busy || chosen === 0}
              className={`${primary} flex-1 sm:flex-none`}
            >
              {props.busy === "import" ? t.applying : t.apply(chosen)}
            </button>
          </div>
        </>
      )}

      <section aria-labelledby="imp-history" className="flex flex-col gap-1">
        <h3 id="imp-history" className="text-sm font-semibold">
          {t.history}
        </h3>
        {props.undone && (
          <p role="status" className="text-wiki-success text-sm">
            {t.undone}
          </p>
        )}
        {props.history.length === 0 ? (
          <p className="text-wiki-muted text-sm">{t.historyEmpty}</p>
        ) : (
          <ul className="border-wiki-border rounded-wiki border px-3">
            {props.history.map((item) => (
              <li
                key={item.id}
                className="border-wiki-border flex flex-wrap items-center justify-between gap-2 border-b py-2 text-sm last:border-b-0"
              >
                <span className={item.undone ? "text-wiki-muted line-through" : ""}>
                  <span suppressHydrationWarning>
                    {t.historyRow(
                      new Date(item.createdAt).toLocaleString("es", {
                        dateStyle: "short",
                        timeStyle: "short",
                      }),
                      item.fields,
                      item.created,
                      item.notes,
                      item.objects,
                    )}
                  </span>
                  {item.undone && <span className="no-underline"> ({t.historyUndone})</span>}
                </span>
                {item.undoable ? (
                  <button
                    type="button"
                    onClick={() => props.onUndo(item.id)}
                    disabled={busy}
                    className={button}
                  >
                    {props.busy === "undo" ? t.undoing : t.undo}
                  </button>
                ) : (
                  !item.undone && <span className="text-wiki-muted text-xs">{t.historyWait}</span>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
