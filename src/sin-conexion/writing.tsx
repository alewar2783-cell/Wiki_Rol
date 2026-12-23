import {
  createContext,
  type ReactNode,
  use,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { offlineAppText } from "@/i18n/sin-conexion";
import { journalLines, type LineType } from "@/lib/offline/journal-text";
import type { JournalChapterCopy, JournalCopy } from "@/lib/offline/own-copy";
import type { CopyBlock } from "@/lib/offline/reading-copy-shape";
import {
  dropUnsent,
  keepUnsent,
  listUnsent,
  MAX_UNSENT_CHARS,
  stampOf,
  type Unsent,
  withUnsentLock,
} from "@/lib/offline/unsent";
import { Blocks, EditContext, type EditableBlock } from "./blocks";
import { BACK_EVENT, beginWriting, endWriting } from "./reconnect";

// Escribir el diario sin conexión (T6b). Lo que se escribe se guarda solo, a medida que se escribe, en la lista de envíos del
// dispositivo (lib/offline/unsent.ts); la web la envía al volver internet. Acá nada se manda ni se borra solo.

const t = offlineAppText.write;
const days = new Intl.DateTimeFormat("es", { day: "numeric", month: "long" });

/** Lo que se está escribiendo. `place`: en qué parte de la pantalla; `original`: el párrafo como estaba. */
type Open = { place: string; row: Unsent; original?: string };
type Desk = {
  account: string | null;
  rows: Unsent[];
  open: Open | null;
  write: (open: Open) => void;
  close: () => void;
  remove: (row: Unsent) => void;
};
const DeskContext = createContext<Desk | null>(null);
const useDesk = () => use(DeskContext)!;

export function Writing({
  account,
  initial,
  children,
}: {
  account: string | null;
  initial: Unsent[];
  children: ReactNode;
}) {
  const [rows, setRows] = useState(initial);
  const [open, setOpen] = useState<Open | null>(null);
  const reload = useCallback(() => {
    if (account) listUnsent(account).then(setRows, () => {});
  }, [account]);
  const desk = useMemo<Desk>(
    () => ({
      account,
      rows,
      open,
      write: setOpen,
      close: () => {
        setOpen(null);
        reload();
      },
      remove: (row) => void dropUnsent([row.id]).then(reload, () => {}),
    }),
    [account, rows, open, reload],
  );
  return <DeskContext value={desk}>{children}</DeskContext>;
}

export const useUnsentCount = () => useDesk().rows.length;

const newRow = (
  account: string,
  journal: JournalCopy,
  where: Pick<Unsent, "chapter" | "title" | "block">,
): Unsent => ({
  id: crypto.randomUUID(),
  account,
  at: Date.now(),
  participation: journal.participation,
  journal: journal.id,
  name: journal.name,
  worldName: journal.worldName,
  text: "",
  ...where,
});

/** Un botón que abre el lugar donde se escribe, o ese lugar si ya está abierto. */
function Place({ at, children }: { at: string; children: ReactNode }) {
  const { open } = useDesk();
  return open?.place === at ? <Composer key={open.row.id} open={open} /> : children;
}

const SAVE_AFTER_MS = 300;

function Composer({ open }: { open: Open }) {
  const { close } = useDesk();
  const { row, original } = open;
  const [text, setText] = useState(row.text || (original ?? ""));
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const [back, setBack] = useState(false);
  const box = useRef<HTMLTextAreaElement>(null);
  const latest = useRef(text);
  const saved = useRef(row.text);

  const queue = useRef<Promise<void>>(Promise.resolve());

  /** Guarda lo último que se escribió. De a una vez: una escritura vieja no puede pisar a la nueva. */
  const save = useCallback(() => {
    const next = async () => {
      // Un párrafo que quedó como estaba no es un cambio
      const value = latest.current.trim() === (original ?? "").trim() ? "" : latest.current;
      if (value === saved.current) return;
      await keepUnsent({ ...row, text: value });
      saved.current = value;
    };
    queue.current = queue.current.then(next, next);
    return queue.current;
  }, [row, original]);

  useEffect(() => {
    let release = () => {};
    let gone = false;
    beginWriting();
    // Con el candado tomado, otra pestaña con internet no envía esto a medio escribir
    withUnsentLock(true, async () => {
      if (gone) return;
      // Si ya estaba en la lista y mientras tanto se envió, no hay nada que cambiar
      const current = (await listUnsent(row.account)).find((one) => one.id === row.id);
      if (row.text && (!current || current.tried)) return close();
      if (gone) return;
      await new Promise<void>((resolve) => {
        release = resolve;
        setReady(true);
      });
    }).catch(() => setReady(true));
    const flush = () => void save().catch(() => setFailed(true));
    const onBack = () => setBack(true);
    window.addEventListener(BACK_EVENT, onBack);
    window.addEventListener("pagehide", flush);
    document.addEventListener("visibilitychange", flush);
    return () => {
      gone = true;
      window.removeEventListener(BACK_EVENT, onBack);
      window.removeEventListener("pagehide", flush);
      document.removeEventListener("visibilitychange", flush);
      void save()
        .catch(() => {})
        .then(() => {
          release();
          endWriting();
        });
    };
    // (un Composer es de una sola cosa: `row` no cambia mientras está abierto)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    if (ready) box.current?.focus();
  }, [ready]);
  useEffect(() => {
    latest.current = text;
    const timer = window.setTimeout(
      () =>
        save().then(
          () => setFailed(false),
          () => setFailed(true),
        ),
      SAVE_AFTER_MS,
    );
    return () => window.clearTimeout(timer);
  }, [text, save]);

  const finish = () =>
    save().then(
      () => {
        // Que el navegador no lo borre cuando le falte lugar; si no quiere, funciona igual
        void navigator.storage?.persist?.().catch(() => false);
        close();
      },
      () => setFailed(true), // no se cierra: el texto sigue a la vista para copiarlo
    );
  const discard = () => {
    if (text.trim() && text !== original && !window.confirm(t.confirmDiscard)) return;
    latest.current = "";
    void finish();
  };
  /** Pone «# » o «- » al principio de la línea donde está el cursor, o lo saca. */
  const prefix = (mark: string) => {
    const at = box.current?.selectionStart ?? text.length;
    const start = text.lastIndexOf("\n", at - 1) + 1;
    const has = text.startsWith(mark, start);
    setText(text.slice(0, start) + (has ? "" : mark) + text.slice(start + (has ? mark.length : 0)));
    box.current?.focus();
  };

  const label = row.block ? t.changeLabel : row.chapter ? t.moreLabel : t.noteLabel;
  return (
    <div className="escribir">
      <textarea
        ref={box}
        aria-label={label}
        value={text}
        rows={row.block ? 3 : 6}
        maxLength={MAX_UNSENT_CHARS}
        disabled={!ready}
        placeholder={ready ? undefined : t.wait}
        onChange={(event) => setText(event.target.value)}
      />
      {back && <p role="status">{t.back}</p>}
      {failed && <p role="alert">{t.notKept}</p>}
      <div className="acciones">
        <button type="button" onClick={() => void finish()}>
          {t.done}
        </button>
        {!row.block && (
          <>
            <button type="button" className="suave" onClick={() => prefix("# ")}>
              {t.heading}
            </button>
            <button type="button" className="suave" onClick={() => prefix("- ")}>
              {t.list}
            </button>
          </>
        )}
        <button type="button" className="suave" onClick={discard}>
          {t.discard}
        </button>
      </div>
      <p className="nota">
        {row.block ? t.changeHint : `${row.chapter ? t.moreHint : t.noteHint} ${t.lines}`}
      </p>
    </div>
  );
}

const KINDS: Record<LineType, CopyBlock["kind"]> = {
  paragraph: "text",
  heading_1: "h1",
  heading_2: "h2",
  heading_3: "h3",
  quote: "quote",
  bulleted_item: "bullet",
  numbered_item: "number",
  todo_item: "todo",
};
/** Lo escrito, dibujado como va a quedar en el diario. */
function drawnLines(text: string): CopyBlock[] {
  let n = 0;
  return journalLines(text).map((line) => {
    n = line.type === "numbered_item" ? n + 1 : 0;
    return { kind: KINDS[line.type], text: line.text, ...(n ? { n } : {}) };
  });
}

/** Un texto sin enviar, con lo que se puede hacer con él. */
function Pending({
  row,
  original,
  children,
}: {
  row: Unsent;
  original?: string;
  children?: ReactNode;
}) {
  const { write, remove } = useDesk();
  const [copied, setCopied] = useState(false);
  const place = `row:${row.id}`;
  return (
    <Place at={place}>
      <div className="pendiente">
        {children ?? <Blocks blocks={drawnLines(row.text)} />}
        <p className="nota">{t.unsent(stampOf(row.at))}</p>
        {(row.refusedAt || row.tried) && (
          <p className="nota">{row.refusedAt ? t.refused : t.tried}</p>
        )}
        <div className="acciones">
          {!row.tried && (
            <button
              type="button"
              className="suave"
              onClick={() => write({ place, row, ...(original === undefined ? {} : { original }) })}
            >
              {t.changeOne}
            </button>
          )}
          <button
            type="button"
            className="suave"
            onClick={() =>
              void navigator.clipboard?.writeText(row.text).then(
                () => setCopied(true),
                () => {},
              )
            }
          >
            {copied ? t.copied : t.copy}
          </button>
          <button
            type="button"
            className="suave"
            onClick={() => window.confirm(t.confirmRemove) && remove(row)}
          >
            {t.remove}
          </button>
        </div>
      </div>
    </Place>
  );
}

/** En la lista de capítulos: escribir una nota nueva, y las que faltan enviar. */
export function JournalNotes({ journal }: { journal: JournalCopy }) {
  const { account, rows, open, write } = useDesk();
  const place = `note:${journal.id}`;
  return (
    <>
      <Place at={place}>
        <p>
          <button
            type="button"
            disabled={!account || open !== null}
            onClick={() =>
              account &&
              write({
                place,
                row: newRow(account, journal, {
                  chapter: null,
                  title: t.noteTitle(days.format(new Date())),
                  block: null,
                }),
              })
            }
          >
            {t.note}
          </button>
        </p>
      </Place>
      {rows
        .filter((row) => row.journal === journal.id && row.chapter === null)
        .map((row) => (
          <Pending key={row.id} row={row} />
        ))}
    </>
  );
}

const editsIn = (blocks: readonly CopyBlock[]): string[] =>
  blocks.flatMap((block) => [
    ...(block.edit ? [block.edit.id] : []),
    ...editsIn(block.children ?? []),
  ]);

/** Un capítulo, con lo que se le cambió y se le agregó sin conexión. */
export function ChapterText({
  journal,
  chapter,
}: {
  journal: JournalCopy;
  chapter: JournalChapterCopy;
}) {
  const { account, rows, open, write } = useDesk();
  const [changing, setChanging] = useState(false);
  const canChange = useMemo(() => editsIn(chapter.blocks).length > 0, [chapter]);
  const place = `chapter:${chapter.id}`;
  const mine = rows.filter((row) => row.chapter === chapter.id);

  const block = (one: EditableBlock, draw: (text: string) => ReactNode) => {
    const at = `block:${one.edit.id}`;
    const original = one.text ?? "";
    const row = mine.find((other) => other.block?.id === one.edit.id);
    if (row)
      return (
        <Pending row={row} original={original}>
          {draw(row.text)}
        </Pending>
      );
    return (
      <>
        <Place at={at}>
          {draw(original)}
          {changing && (
            <button
              type="button"
              className="suave cambiar"
              aria-label={t.changeThis(original)}
              disabled={!account || open !== null}
              onClick={() =>
                account &&
                write({
                  place: at,
                  original,
                  row: newRow(account, journal, {
                    chapter: chapter.id,
                    title: chapter.title,
                    block: { id: one.edit.id, seen: one.edit.seen },
                  }),
                })
              }
            >
              {t.changeOne}
            </button>
          )}
        </Place>
        {open?.place === at && chapter.shared && !one.edit.closed && (
          <p className="nota">{t.changeShared}</p>
        )}
      </>
    );
  };

  return (
    <>
      {canChange && (
        <button
          type="button"
          className="suave"
          aria-pressed={changing}
          onClick={() => setChanging(!changing)}
        >
          {changing ? t.changeDone : t.change}
        </button>
      )}
      <EditContext value={block}>
        <Blocks blocks={chapter.blocks} />
      </EditContext>
      {chapter.blocks.length === 0 && <p className="nota">{offlineAppText.journalView.empty}</p>}
      {mine
        .filter((row) => !row.block)
        .map((row) => (
          <Pending key={row.id} row={row} />
        ))}
      <Place at={place}>
        <p>
          <button
            type="button"
            disabled={!account || open !== null}
            onClick={() =>
              account &&
              write({
                place,
                row: newRow(account, journal, {
                  chapter: chapter.id,
                  title: chapter.title,
                  block: null,
                }),
              })
            }
          >
            {t.more}
          </button>
        </p>
      </Place>
    </>
  );
}

/**
 * Lo que falta enviar y no tiene dónde mostrarse: su diario ya no está guardado (venció, o se perdió el acceso), o cambió el
 * capítulo. Nunca se borra solo.
 */
export function LostTexts({ journals }: { journals: readonly JournalCopy[] }) {
  const { rows } = useDesk();
  const lost = rows.filter((row) => {
    const journal = journals.find((one) => one.id === row.journal);
    if (!journal) return true;
    if (row.chapter === null) return false;
    const chapter = journal.chapters.find((one) => one.id === row.chapter);
    return !chapter || (row.block !== null && !editsIn(chapter.blocks).includes(row.block.id));
  });
  if (lost.length === 0) return null;
  return (
    <section aria-label={t.lost}>
      <h2>{t.lost}</h2>
      {lost.map((row) => (
        <div key={row.id}>
          <p className="nota">{`${row.name} · ${row.worldName} · ${row.title}`}</p>
          <Pending row={row} />
        </div>
      ))}
    </section>
  );
}
