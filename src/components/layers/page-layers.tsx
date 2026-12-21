"use client";

import { useState, useTransition } from "react";
import { es } from "@/i18n/es";
import type { PageLayer, PageNote } from "@/lib/layers/types";
import { deleteLayer, deleteNote, saveLayer, saveNote } from "@/server/actions/layers";

const t = es.layers;
const field = "border-wiki-border min-h-10 rounded border bg-transparent px-2 text-sm";
const button =
  "border-wiki-border min-h-10 rounded border px-3 text-sm hover:bg-wiki-surface-raised disabled:opacity-50";

export type LayerScope = {
  scope: "campaign" | "playthrough";
  id: string;
  name: string;
  /** Los jugadores a quienes se puede revelar solo a uno (participaciones de ese alcance). */
  participants: { participationId: string; label: string }[];
};

type Props = {
  worldSlug: string;
  pageId: string;
  layers: PageLayer[];
  notes: PageNote[];
  /** Solo el GM, y sin «Ver como…». */
  scopes: LayerScope[] | null;
  isGm: boolean;
  /** Los compañeros de la partida activa (para compartir una nota); null = no puede escribir. */
  mates: { participationId: string; label: string }[] | null;
};

export function PageLayers({ worldSlug, pageId, layers, notes, scopes, isGm, mates }: Props) {
  const showLayers = scopes ? true : layers.length > 0;
  const showNotes = notes.length > 0 || mates !== null;
  if (!showLayers && !showNotes) return null;
  return (
    <section aria-labelledby="layers-title" className="mt-8 flex flex-col gap-4">
      {showLayers && (
        <>
          <h2 id="layers-title" className="text-lg font-semibold">
            {t.title}
          </h2>
          {scopes
            ? scopes.map((scope) => (
                <LayerEditor
                  key={`${scope.scope}:${scope.id}`}
                  worldSlug={worldSlug}
                  pageId={pageId}
                  scope={scope}
                  layer={layers.find((l) => l.scopeId === scope.id) ?? null}
                />
              ))
            : layers.map((layer) => <LayerView key={layer.id} layer={layer} />)}
        </>
      )}
      {showNotes && (
        <Notes worldSlug={worldSlug} pageId={pageId} notes={notes} mates={mates} isGm={isGm} />
      )}
    </section>
  );
}

function scopeTitle(scope: "campaign" | "playthrough", name: string) {
  return scope === "campaign" ? t.inCampaign(name) : t.inPlaythrough(name);
}

function LayerView({ layer }: { layer: PageLayer }) {
  return (
    <article className="border-wiki-border flex flex-col gap-2 rounded border p-3">
      <header className="flex flex-wrap items-center gap-2">
        <h3 className="font-medium">{scopeTitle(layer.scope, layer.scopeName)}</h3>
        <span className="bg-wiki-surface-raised rounded px-2 py-0.5 text-xs">
          {layer.revealedToMeOnly ? t.revealedToYou : t.revealedToAll}
        </span>
        {!layer.knownByActive && <span className="text-wiki-danger text-xs">{t.unknown}</span>}
      </header>
      {layer.body.split(/\n{2,}/).map((paragraph, i) => (
        <p key={i} className="whitespace-pre-wrap">
          {paragraph}
        </p>
      ))}
    </article>
  );
}

function LayerEditor({
  worldSlug,
  pageId,
  scope,
  layer,
}: {
  worldSlug: string;
  pageId: string;
  scope: LayerScope;
  layer: PageLayer | null;
}) {
  const [body, setBody] = useState(layer?.body ?? "");
  const current = layer?.manage;
  // «gm» | «all» | id de una participación
  const initial =
    !current || current.visibility === "gm"
      ? "gm"
      : current.visibility === "all"
        ? "all"
        : (current.visibleTo[0] ?? "gm");
  const [audience, setAudience] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const [busy, start] = useTransition();
  const several = current?.visibility === "custom" && current.visibleTo.length > 1;

  const save = () => {
    setError(null);
    start(async () => {
      const result = await saveLayer(worldSlug, {
        pageId,
        scope: scope.scope,
        scopeId: scope.id,
        body,
        visibility: audience === "gm" || audience === "all" ? audience : "custom",
        visibleTo: audience === "gm" || audience === "all" ? [] : [audience],
      });
      if (!result.ok) setError(result.error);
    });
  };

  return (
    <article className="border-wiki-border flex flex-col gap-2 rounded border p-3">
      <h3 className="font-medium">{scopeTitle(scope.scope, scope.name)}</h3>
      <textarea
        value={body}
        onChange={(e) => setBody(e.target.value)}
        maxLength={8000}
        rows={4}
        aria-label={scopeTitle(scope.scope, scope.name)}
        placeholder={t.placeholder}
        className={`${field} py-2`}
      />
      <div className="flex flex-wrap items-center gap-2">
        <label className="flex items-center gap-2 text-sm">
          {t.whoSees}
          <select value={audience} onChange={(e) => setAudience(e.target.value)} className={field}>
            <option value="gm">{t.hidden}</option>
            <option value="all">{t.allPlayers}</option>
            {several && <option value={audience}>{t.severalPlayers}</option>}
            {scope.participants.map((p) => (
              <option key={p.participationId} value={p.participationId}>
                {t.onlyOne(p.label)}
              </option>
            ))}
          </select>
        </label>
        <button type="button" onClick={save} disabled={busy} className={button}>
          {t.save}
        </button>
        {layer && (
          <button
            type="button"
            disabled={busy}
            className={button}
            onClick={() =>
              start(async () => {
                const result = await deleteLayer(worldSlug, layer.id);
                if (!result.ok) setError(result.error);
                else setBody("");
              })
            }
          >
            {t.remove}
          </button>
        )}
      </div>
      {error && (
        <p role="alert" className="text-wiki-danger text-sm">
          {error}
        </p>
      )}
    </article>
  );
}

function Notes({
  worldSlug,
  pageId,
  notes,
  mates,
  isGm,
}: {
  worldSlug: string;
  pageId: string;
  notes: PageNote[];
  mates: Props["mates"];
  isGm: boolean;
}) {
  const [editing, setEditing] = useState<PageNote | null>(null);
  const [body, setBody] = useState("");
  const [shared, setShared] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, start] = useTransition();

  const reset = () => {
    setEditing(null);
    setBody("");
    setShared([]);
  };
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    start(async () => {
      const result = await saveNote(worldSlug, {
        pageId,
        noteId: editing?.id,
        body,
        sharedWith: shared,
      });
      if (!result.ok) return setError(result.error);
      reset();
    });
  };

  return (
    <div className="flex flex-col gap-3">
      <h2 className="text-lg font-semibold">{t.notesTitle}</h2>
      {isGm && <p className="text-wiki-muted text-xs">{t.gmSeesAll}</p>}
      {notes.map((note) => (
        <article
          key={note.id}
          className="border-wiki-border flex flex-col gap-1 rounded border p-3"
        >
          <p className="text-sm font-medium">
            {note.mine ? t.you : t.sharedBy(note.authorName, note.authorPlayer)}
            {isGm || note.mine ? ` · ${note.playthroughName}` : ""}
          </p>
          <p className="whitespace-pre-wrap">{note.body}</p>
          <p className="text-wiki-muted text-xs">
            {note.sharedWith.length === 0
              ? t.notShared
              : t.sharedWithList(note.sharedWith.map((m) => m.name).join(", "))}
          </p>
          {(note.mine || isGm) && (
            <div className="flex gap-2">
              {note.mine && (
                <button
                  type="button"
                  className={button}
                  onClick={() => {
                    setEditing(note);
                    setBody(note.body);
                    setShared(note.sharedWith.map((m) => m.participationId));
                  }}
                >
                  {t.edit}
                </button>
              )}
              <button
                type="button"
                disabled={busy}
                className={button}
                onClick={() =>
                  start(async () => {
                    const result = await deleteNote(worldSlug, note.id);
                    if (!result.ok) setError(result.error);
                  })
                }
              >
                {t.remove}
              </button>
            </div>
          )}
        </article>
      ))}
      {mates && (
        <form onSubmit={submit} className="flex flex-col gap-2">
          <textarea
            value={body}
            onChange={(e) => setBody(e.target.value)}
            maxLength={4000}
            rows={3}
            required
            aria-label={t.noteLabel}
            placeholder={t.notePlaceholder}
            className={`${field} py-2`}
          />
          {mates.length > 0 && (
            <fieldset className="flex flex-wrap gap-3 text-sm">
              <legend className="text-wiki-muted mb-1 text-xs">{t.shareWith}</legend>
              {mates.map((mate) => (
                <label key={mate.participationId} className="flex items-center gap-1">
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
          )}
          <div className="flex gap-2">
            <button type="submit" disabled={busy} className={button}>
              {editing ? t.saveChanges : t.addNote}
            </button>
            {editing && (
              <button type="button" className={button} onClick={reset}>
                {t.cancel}
              </button>
            )}
          </div>
        </form>
      )}
      {error && (
        <p role="alert" className="text-wiki-danger text-sm">
          {error}
        </p>
      )}
    </div>
  );
}
