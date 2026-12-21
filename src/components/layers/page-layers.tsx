"use client";

import { useId, useOptimistic, useState, useTransition, type ReactNode } from "react";
import { EyeSlashIcon } from "@/components/icons/eye-slash";
import { FlagIcon } from "@/components/icons/flag";
import { NotePencilIcon } from "@/components/icons/note-pencil";
import { PencilSimpleIcon } from "@/components/icons/pencil-simple";
import { PlusIcon } from "@/components/icons/plus";
import { TrashIcon } from "@/components/icons/trash";
import { UsersThreeIcon } from "@/components/icons/users-three";
import { es } from "@/i18n/es";
import type { PageLayer, PageNote } from "@/lib/layers/types";
import { deleteLayer, deleteNote, saveLayer, saveNote } from "@/server/actions/layers";

const t = es.layers;
const field =
  "border-wiki-glass-line-strong bg-wiki-control rounded-wiki w-full border px-3 py-2 text-sm";
// Lo que solo ve el GM: borde punteado y rayado, además del rótulo «Oculta» (nunca solo el color)
const gmOnly =
  "border-wiki-gm-line border-dashed bg-[repeating-linear-gradient(135deg,color-mix(in_srgb,var(--vis-gm)_10%,transparent)_0_6px,transparent_6px_12px)]";

export type LayerScope = {
  scope: "campaign" | "playthrough";
  id: string;
  name: string;
  /** Los jugadores a quienes se puede revelar solo a uno (participaciones de ese alcance). */
  participants: { participationId: string; label: string }[];
};

/** La partida activa de quien mira: donde anota, y con quién puede compartir. */
export type NoteTable = {
  playthroughId: string;
  mates: { participationId: string; label: string }[];
};

type Props = {
  worldSlug: string;
  pageId: string;
  layers: PageLayer[];
  notes: PageNote[];
  /** Solo el GM, y sin «Ver como…». */
  scopes: LayerScope[] | null;
  isGm: boolean;
  /** null = no puede escribir notas (el GM, «Ver como…» o un jugador sin personaje activo). */
  table: NoteTable | null;
};

type Outcome = { ok: true } | { ok: false; error: string };

/** Corre una acción del servidor y guarda su error. */
function useAction() {
  const [error, setError] = useState<string | null>(null);
  const [busy, start] = useTransition();
  const run = (action: () => Promise<Outcome>, onDone?: () => void) => {
    setError(null);
    start(async () => {
      const result = await action();
      if (result.ok) onDone?.();
      else setError(result.error);
    });
  };
  return { busy, error, run, start, setError };
}

export function PageLayers({ worldSlug, pageId, layers, notes, scopes, isGm, table }: Props) {
  const layerOf = (scope: LayerScope) =>
    layers.find((l) => l.scope === scope.scope && l.scopeId === scope.id);
  const showNotes = notes.length > 0 || table !== null;
  if (!scopes?.length && layers.length === 0 && !showNotes) return null;
  return (
    <section aria-label={t.title} className="mt-8 flex flex-col gap-3">
      {scopes ? (
        <GmLayers worldSlug={worldSlug} pageId={pageId} scopes={scopes} layerOf={layerOf} />
      ) : (
        layers.map((layer) => <LayerView key={layer.id} layer={layer} />)
      )}
      {showNotes && (
        <Notes worldSlug={worldSlug} pageId={pageId} notes={notes} table={table} isGm={isGm} />
      )}
    </section>
  );
}

function scopeTitle(scope: "campaign" | "playthrough", name: string) {
  return scope === "campaign" ? t.inCampaign(name) : t.inPlaythrough(name);
}

function Box({
  icon,
  title,
  aside,
  hidden = false,
  children,
}: {
  icon: ReactNode;
  title: string;
  aside?: ReactNode;
  hidden?: boolean;
  children: ReactNode;
}) {
  const id = useId();
  return (
    <article aria-labelledby={id} className={`wiki-glass ${hidden ? gmOnly : ""}`}>
      <header className="border-wiki-line flex flex-wrap items-center gap-x-3 gap-y-2 border-b px-4 py-2">
        <h2 id={id} className="t-label flex min-w-0 flex-[1_1_12rem] items-center gap-2">
          <span className="shrink-0">{icon}</span>
          {title}
        </h2>
        {aside}
      </header>
      <div className="flex flex-col gap-3 px-4 py-3">{children}</div>
    </article>
  );
}

const scopeIcon = (scope: "campaign" | "playthrough") =>
  scope === "campaign" ? <FlagIcon size={16} /> : <UsersThreeIcon size={16} />;

function LayerText({ body }: { body: string }) {
  return body
    .split(/\n{2,}/)
    .filter((paragraph) => paragraph.trim())
    .map((paragraph, i) => (
      <p key={i} className="wiki-read whitespace-pre-wrap">
        {paragraph}
      </p>
    ));
}

function ErrorText({ error }: { error: string | null }) {
  return error ? (
    <p role="alert" className="text-wiki-danger text-sm">
      {error}
    </p>
  ) : null;
}

function LayerView({ layer }: { layer: PageLayer }) {
  return (
    <Box
      icon={scopeIcon(layer.scope)}
      title={scopeTitle(layer.scope, layer.scopeName)}
      aside={
        <span className="border-wiki-line text-wiki-muted rounded-full border px-2.5 py-0.5 text-xs">
          {layer.revealedToMeOnly ? t.revealedToYou : t.revealedToAll}
        </span>
      }
    >
      {!layer.knownByActive && <p className="text-wiki-danger text-xs">{t.unknown}</p>}
      <LayerText body={layer.body} />
    </Box>
  );
}

/** Las capas escritas y, para las que faltan, un botón: así la página no se llena de cajas vacías. */
function GmLayers({
  worldSlug,
  pageId,
  scopes,
  layerOf,
}: {
  worldSlug: string;
  pageId: string;
  scopes: LayerScope[];
  layerOf: (scope: LayerScope) => PageLayer | undefined;
}) {
  const [adding, setAdding] = useState<string | null>(null);
  const missing = scopes.filter((scope) => !layerOf(scope) && scope.id !== adding);
  return (
    <>
      {scopes.map((scope) => {
        const layer = layerOf(scope);
        if (!layer && scope.id !== adding) return null;
        return (
          <LayerEditor
            key={scope.id}
            worldSlug={worldSlug}
            pageId={pageId}
            scope={scope}
            layer={layer ?? null}
            onClose={() => setAdding(null)}
          />
        );
      })}
      {missing.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-wiki-muted text-xs">{t.addLayer}</span>
          {missing.map((scope) => (
            <button
              key={scope.id}
              type="button"
              className="btn btn-ghost btn-sm max-w-full"
              onClick={() => setAdding(scope.id)}
            >
              <PlusIcon size={14} className="shrink-0" />
              <span className="truncate">{scopeTitle(scope.scope, scope.name)}</span>
            </button>
          ))}
        </div>
      )}
    </>
  );
}

const SEVERAL = "several";

/** «gm», «all», el id de una participación o «several» (varias: hoy la pantalla no lo ofrece). */
function audienceOf(layer: PageLayer | null) {
  const manage = layer?.manage;
  if (!manage || manage.visibility === "gm") return "gm";
  if (manage.visibility === "all") return "all";
  return manage.visibleTo.length > 1 ? SEVERAL : (manage.visibleTo[0] ?? "gm");
}

function LayerEditor({
  worldSlug,
  pageId,
  scope,
  layer,
  onClose,
}: {
  worldSlug: string;
  pageId: string;
  scope: LayerScope;
  layer: PageLayer | null;
  onClose: () => void;
}) {
  const title = scopeTitle(scope.scope, scope.name);
  const [draft, setDraft] = useState<string | null>(layer ? null : "");
  const [audience, showAudience] = useOptimistic(audienceOf(layer));
  const { busy, error, run, start, setError } = useAction();
  const target = { pageId, scope: scope.scope, scopeId: scope.id };

  const reveal = (value: string) => {
    if (!layer || value === SEVERAL) return;
    const everyoneOrNobody = value === "gm" || value === "all";
    setError(null);
    start(async () => {
      showAudience(value);
      const result = await saveLayer(worldSlug, {
        ...target,
        body: layer.body,
        visibility: everyoneOrNobody ? value : "custom",
        visibleTo: everyoneOrNobody ? [] : [value],
      });
      if (!result.ok) setError(result.error);
    });
  };
  const close = () => {
    setDraft(null);
    onClose();
  };

  return (
    <Box
      icon={scopeIcon(scope.scope)}
      title={title}
      hidden={audience === "gm"}
      aside={
        layer ? (
          <span className="flex items-center gap-2">
            {audience === "gm" && <EyeSlashIcon size={16} className="text-wiki-gm shrink-0" />}
            <select
              value={audience}
              disabled={busy}
              onChange={(e) => reveal(e.target.value)}
              aria-label={t.whoSees(title)}
              className={`bg-wiki-control rounded-wiki h-8 max-w-56 border px-2 text-xs pointer-coarse:h-11 ${
                audience === "gm"
                  ? "border-wiki-gm-line text-wiki-gm"
                  : "border-wiki-glass-line-strong"
              }`}
            >
              <option value="gm">{t.hidden}</option>
              <option value="all">{t.allPlayers}</option>
              {audience === SEVERAL && <option value={SEVERAL}>{t.severalPlayers}</option>}
              {scope.participants.map((p) => (
                <option key={p.participationId} value={p.participationId}>
                  {t.onlyOne(p.label)}
                </option>
              ))}
            </select>
          </span>
        ) : (
          <span className="text-wiki-gm flex items-center gap-1.5 text-xs">
            <EyeSlashIcon size={16} />
            {t.bornHidden}
          </span>
        )
      }
    >
      {draft === null ? (
        <>
          <LayerText body={layer?.body ?? ""} />
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => setDraft(layer?.body ?? "")}
            >
              <PencilSimpleIcon size={14} />
              {t.edit}
            </button>
            {layer && (
              <button
                type="button"
                disabled={busy}
                className="btn btn-danger btn-sm"
                onClick={() => {
                  if (!window.confirm(t.confirmRemoveLayer)) return;
                  run(() => deleteLayer(worldSlug, layer.id));
                }}
              >
                <TrashIcon size={14} />
                {t.remove}
              </button>
            )}
          </div>
        </>
      ) : (
        <form
          className="flex flex-col gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            run(() => saveLayer(worldSlug, { ...target, body: draft }), close);
          }}
        >
          <textarea
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            maxLength={8000}
            rows={5}
            required
            autoFocus
            aria-label={title}
            placeholder={t.placeholder}
            className={field}
          />
          <FormButtons busy={busy} label={t.save} onCancel={close} />
        </form>
      )}
      <ErrorText error={error} />
    </Box>
  );
}

function FormButtons({
  busy,
  label,
  onCancel,
}: {
  busy: boolean;
  label: string;
  onCancel: () => void;
}) {
  return (
    <div className="flex gap-2">
      <button type="submit" disabled={busy} className="btn btn-primary btn-sm">
        {label}
      </button>
      <button type="button" disabled={busy} className="btn btn-sm" onClick={onCancel}>
        {t.cancel}
      </button>
    </div>
  );
}

function Notes({
  worldSlug,
  pageId,
  notes,
  table,
  isGm,
}: {
  worldSlug: string;
  pageId: string;
  notes: PageNote[];
  table: NoteTable | null;
  isGm: boolean;
}) {
  const [body, setBody] = useState("");
  const { busy, error, run } = useAction();
  return (
    <Box
      icon={<NotePencilIcon size={16} />}
      title={t.notesTitle}
      aside={
        <span className="text-wiki-muted text-xs">{isGm ? t.gmSeesAll : t.playerSeesOwn}</span>
      }
    >
      {notes.length > 0 ? (
        <ul className="divide-wiki-line divide-y">
          {notes.map((note) => (
            <Note
              key={note.id}
              worldSlug={worldSlug}
              pageId={pageId}
              note={note}
              table={table}
              isGm={isGm}
            />
          ))}
        </ul>
      ) : (
        <p className="text-wiki-muted text-sm">{t.noNotes}</p>
      )}
      {table && (
        <form
          className="flex flex-col items-start gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            run(
              () => saveNote(worldSlug, { pageId, body }),
              () => setBody(""),
            );
          }}
        >
          <textarea
            value={body}
            onChange={(e) => setBody(e.target.value)}
            maxLength={4000}
            rows={2}
            required
            aria-label={t.noteLabel}
            placeholder={t.notePlaceholder}
            className={field}
          />
          <button type="submit" disabled={busy} className="btn btn-sm">
            {t.addNote}
          </button>
        </form>
      )}
      <ErrorText error={error} />
    </Box>
  );
}

function Note({
  worldSlug,
  pageId,
  note,
  table,
  isGm,
}: {
  worldSlug: string;
  pageId: string;
  note: PageNote;
  table: NoteTable | null;
  isGm: boolean;
}) {
  const [mode, setMode] = useState<"read" | "edit" | "share">("read");
  const [body, setBody] = useState(note.body);
  const [shared, setShared] = useState<string[]>([]);
  const { busy, error, run } = useAction();
  const own = note.mine && table !== null;
  // Solo se comparte con la mesa de la nota: si es de otra partida, primero hay que jugar en esa
  const mates = own && table.playthroughId === note.playthroughId ? table.mates : [];
  const sharedIds = note.sharedWith.map((m) => m.participationId);
  const close = () => setMode("read");
  const audience = note.sharedWith.length
    ? t.sharedWithList(
        note.sharedWith.map((m) => (m.player ? `${m.name} (${m.player})` : m.name)).join(", "),
      )
    : note.mine
      ? t.onlyYouAndGm
      : t.notShared;

  return (
    <li className="flex flex-col gap-2 py-3 first:pt-0 last:pb-0">
      {mode === "edit" ? (
        <form
          className="flex flex-col gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            run(
              () => saveNote(worldSlug, { pageId, noteId: note.id, body, sharedWith: sharedIds }),
              close,
            );
          }}
        >
          <textarea
            value={body}
            onChange={(e) => setBody(e.target.value)}
            maxLength={4000}
            rows={3}
            required
            autoFocus
            aria-label={t.editNoteLabel}
            className={field}
          />
          <FormButtons busy={busy} label={t.save} onCancel={close} />
        </form>
      ) : (
        <div className="flex flex-wrap items-start gap-x-4 gap-y-2">
          <div className="min-w-48 flex-1">
            <p className="text-sm whitespace-pre-wrap">{note.body}</p>
            <p className="text-wiki-muted mt-0.5 text-xs">
              {[
                note.mine ? t.you : t.noteBy(note.authorName, note.authorPlayer),
                audience,
                note.playthroughName,
              ].join(" · ")}
            </p>
          </div>
          {mode === "read" && (own || isGm) && (
            <div className="flex flex-wrap gap-1.5">
              {mates.length > 0 && (
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => {
                    setShared(sharedIds);
                    setMode("share");
                  }}
                >
                  <UsersThreeIcon size={14} />
                  {t.share}
                </button>
              )}
              {own && (
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => {
                    setBody(note.body);
                    setMode("edit");
                  }}
                >
                  <PencilSimpleIcon size={14} />
                  {t.edit}
                </button>
              )}
              <button
                type="button"
                disabled={busy}
                aria-label={t.removeNote}
                title={t.removeNote}
                className="btn btn-danger btn-sm"
                onClick={() => {
                  if (!window.confirm(t.confirmRemoveNote)) return;
                  run(() => deleteNote(worldSlug, note.id));
                }}
              >
                <TrashIcon size={14} />
              </button>
            </div>
          )}
        </div>
      )}
      {mode === "share" && (
        <form
          className="border-wiki-line flex flex-col gap-2 border-l-2 pl-3"
          onSubmit={(e) => {
            e.preventDefault();
            run(
              () =>
                saveNote(worldSlug, {
                  pageId,
                  noteId: note.id,
                  body: note.body,
                  sharedWith: shared,
                }),
              close,
            );
          }}
        >
          <fieldset className="flex flex-wrap gap-x-4 text-sm">
            <legend className="text-wiki-muted text-xs">{t.shareWith}</legend>
            {mates.map((mate) => (
              <label
                key={mate.participationId}
                className="flex min-h-9 items-center gap-2 pointer-coarse:min-h-11"
              >
                <input
                  type="checkbox"
                  checked={shared.includes(mate.participationId)}
                  onChange={(e) =>
                    setShared(
                      e.target.checked
                        ? [...shared, mate.participationId]
                        : shared.filter((id) => id !== mate.participationId),
                    )
                  }
                />
                {mate.label}
              </label>
            ))}
          </fieldset>
          <p className="text-wiki-muted text-xs">{t.shareHint}</p>
          <FormButtons busy={busy} label={t.save} onCancel={close} />
        </form>
      )}
      <ErrorText error={error} />
    </li>
  );
}
