"use client";

import { useId, useOptimistic, useState, useTransition, type ReactNode } from "react";
import { CaretRightIcon } from "@/components/icons/caret-right";
import { DotsThreeIcon } from "@/components/icons/dots-three";
import { EyeSlashIcon } from "@/components/icons/eye-slash";
import { FlagIcon } from "@/components/icons/flag";
import { NotePencilIcon } from "@/components/icons/note-pencil";
import { PencilSimpleIcon } from "@/components/icons/pencil-simple";
import { PlusIcon } from "@/components/icons/plus";
import { ShareNetworkIcon } from "@/components/icons/share-network";
import { TrashIcon } from "@/components/icons/trash";
import { UsersThreeIcon } from "@/components/icons/users-three";
import {
  IconButton,
  Menu,
  menuIconTrigger,
  MenuLabel,
  MenuOption,
  MenuSeparator,
} from "@/components/shell/ui";
import { es } from "@/i18n/es";
import type { PageLayer, PageNote } from "@/lib/layers/types";
import {
  addNoteToLayer,
  deleteLayer,
  deleteNote,
  saveLayer,
  saveNote,
} from "@/server/actions/layers";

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
  /** La partida que se está jugando: lo suyo va desplegado y lo demás, plegado. null = todo a la vista. */
  current: { campaignId: string; playthroughId: string } | null;
};

/** Cuántas notas se ven antes de «Ver todas». */
const NOTES_SHOWN = 5;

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

export function PageLayers(props: Props) {
  const { layers, notes, scopes, table, current } = props;
  const isCurrent = (scopeId: string) =>
    !current || scopeId === current.campaignId || scopeId === current.playthroughId;
  const split = (mine: boolean) => ({
    layers: layers.filter((layer) => isCurrent(layer.scopeId) === mine),
    notes: notes.filter((note) => isCurrent(note.playthroughId) === mine),
    scopes: scopes?.filter((scope) => isCurrent(scope.id) === mine) ?? null,
  });
  const here = split(true);
  const elsewhere = split(false);
  const hasElsewhere =
    elsewhere.layers.length > 0 || elsewhere.notes.length > 0 || !!elsewhere.scopes?.length;
  if (!scopes?.length && layers.length === 0 && notes.length === 0 && !table) return null;
  return (
    <section aria-label={t.title} className="flex flex-col gap-3">
      <Group {...props} {...here} compose={table !== null} />
      {hasElsewhere && (
        <details className="group">
          <summary className="text-wiki-muted hover:text-wiki-text flex min-h-9 cursor-pointer list-none items-center gap-2 text-sm pointer-coarse:min-h-11">
            <CaretRightIcon size={14} className="transition-transform group-open:rotate-90" />
            {t.elsewhere}
          </summary>
          <div className="mt-2 flex flex-col gap-3">
            <Group {...props} {...elsewhere} compose={false} />
          </div>
        </details>
      )}
    </section>
  );
}

/** Las capas y las notas de un grupo de campañas y partidas. */
function Group({
  worldSlug,
  pageId,
  layers,
  notes,
  scopes,
  isGm,
  table,
  compose,
}: Props & { compose: boolean }) {
  return (
    <>
      {scopes ? (
        <GmLayers
          worldSlug={worldSlug}
          pageId={pageId}
          scopes={scopes}
          layerOf={(scope) => layers.find((l) => l.scope === scope.scope && l.scopeId === scope.id)}
        />
      ) : (
        layers.map((layer) => <LayerView key={layer.id} layer={layer} />)
      )}
      {(notes.length > 0 || compose) && (
        <Notes
          worldSlug={worldSlug}
          pageId={pageId}
          notes={notes}
          layers={layers}
          table={table}
          compose={compose}
          isGm={isGm}
        />
      )}
    </>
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
      <header className="border-wiki-line flex flex-wrap items-center gap-x-3 gap-y-2 border-b px-4 py-1.5">
        <h2 id={id} className="t-label flex min-w-0 flex-[1_1_12rem] items-center gap-2">
          <span className="shrink-0">{icon}</span>
          {title}
        </h2>
        {aside}
      </header>
      <div className="flex flex-col gap-2 px-4 py-2.5">{children}</div>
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
        <div className="flex flex-wrap items-center gap-x-1 gap-y-0.5">
          <span className="t-label mr-1">{t.addLayer}</span>
          {missing.map((scope) => (
            <button
              key={scope.id}
              type="button"
              className="btn btn-quiet btn-sm max-w-full px-2"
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
            <span className="flex">
              <IconButton
                small
                icon={PencilSimpleIcon}
                label={t.editLayer(title)}
                onClick={() => setDraft(layer.body)}
              />
              <IconButton
                small
                icon={TrashIcon}
                label={t.removeLayer(title)}
                disabled={busy}
                onClick={() => {
                  if (!window.confirm(t.confirmRemoveLayer)) return;
                  run(() => deleteLayer(worldSlug, layer.id));
                }}
              />
            </span>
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
        <LayerText body={layer?.body ?? ""} />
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
  layers,
  table,
  compose,
  isGm,
}: {
  worldSlug: string;
  pageId: string;
  notes: PageNote[];
  layers: PageLayer[];
  table: NoteTable | null;
  /** Si va el campo para anotar (solo en la partida actual). */
  compose: boolean;
  isGm: boolean;
}) {
  const [body, setBody] = useState("");
  const [all, setAll] = useState(false);
  const { busy, error, run } = useAction();
  const visible = all ? notes : notes.slice(0, NOTES_SHOWN);
  return (
    <Box
      icon={<NotePencilIcon size={16} />}
      title={t.notesTitle}
      aside={
        <span className="text-wiki-muted text-xs">{isGm ? t.gmSeesAll : t.playerSeesOwn}</span>
      }
    >
      {compose && (
        <form
          className="flex items-start gap-2"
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
            rows={1}
            required
            aria-label={t.noteLabel}
            placeholder={t.notePlaceholder}
            className={`${field} field-sizing-content max-h-60 min-h-9 py-1.5 pointer-coarse:min-h-11`}
          />
          <button type="submit" disabled={busy} className="btn">
            {t.addNote}
          </button>
        </form>
      )}
      <ErrorText error={error} />
      {notes.length > 0 ? (
        <ul className="divide-wiki-line divide-y">
          {visible.map((note) => (
            <Note
              key={note.id}
              worldSlug={worldSlug}
              pageId={pageId}
              note={note}
              layer={layers.find((layer) => layer.scopeId === note.playthroughId)}
              table={table}
              isGm={isGm}
            />
          ))}
        </ul>
      ) : (
        <p className="text-wiki-muted text-sm">{t.noNotes}</p>
      )}
      {notes.length > NOTES_SHOWN && (
        <button
          type="button"
          className="btn btn-quiet btn-sm self-start"
          onClick={() => setAll(!all)}
        >
          {all ? t.showFewer : t.showAll(notes.length)}
        </button>
      )}
    </Box>
  );
}

const noteDate = new Intl.DateTimeFormat("es-AR", { dateStyle: "medium", timeStyle: "short" });

function Note({
  worldSlug,
  pageId,
  note,
  layer,
  table,
  isGm,
}: {
  worldSlug: string;
  pageId: string;
  note: PageNote;
  /** La capa de la partida de la nota, si ya existe. */
  layer: PageLayer | undefined;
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
  const inLayer = layer?.body.includes(note.body) ?? false;
  const close = () => setMode("read");
  const audience = note.sharedWith.length
    ? t.sharedWithList(
        note.sharedWith.map((m) => (m.player ? `${m.name} (${m.player})` : m.name)).join(", "),
      )
    : note.mine
      ? t.onlyYouAndGm
      : t.notShared;
  const startShare = () => {
    setShared(sharedIds);
    setMode("share");
  };
  const startEdit = () => {
    setBody(note.body);
    setMode("edit");
  };

  return (
    <li className="flex flex-col gap-2 py-1">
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
        <div className="flex items-start gap-2">
          <p className="min-w-0 flex-1 py-1 text-sm wrap-break-word whitespace-pre-wrap">
            {note.body}
          </p>
          <div className="flex shrink-0 items-center">
            {!note.mine && (
              <span className="text-wiki-muted mr-1 max-w-28 truncate text-xs font-semibold">
                {note.authorName}
              </span>
            )}
            {mates.length > 0 && (
              <IconButton
                small
                icon={ShareNetworkIcon}
                label={t.shareNote(audience)}
                className={`max-md:hidden ${sharedIds.length ? "text-wiki-accent" : ""}`}
                onClick={startShare}
              />
            )}
            {own && (
              <IconButton
                small
                icon={PencilSimpleIcon}
                label={t.edit}
                className="max-md:hidden"
                onClick={startEdit}
              />
            )}
            <Menu
              label={t.noteOptions}
              trigger={<DotsThreeIcon size={18} />}
              triggerClass={menuIconTrigger(true)}
              align="right"
              width="w-64"
            >
              <MenuLabel>{t.whoCanSee}</MenuLabel>
              <p className="px-2.5 text-sm">{audience}</p>
              <MenuLabel>{t.writtenBy}</MenuLabel>
              <p className="px-2.5 pb-1 text-sm">
                {note.mine ? t.you : t.author(note.authorName, note.authorPlayer)}
                <span className="text-wiki-muted block text-xs">
                  {note.playthroughName} · {noteDate.format(new Date(note.createdAt))}
                </span>
              </p>
              {(own || isGm) && <MenuSeparator />}
              {mates.length > 0 && (
                <MenuOption icon={ShareNetworkIcon} onClick={startShare}>
                  {t.share}
                </MenuOption>
              )}
              {own && (
                <MenuOption icon={PencilSimpleIcon} onClick={startEdit}>
                  {t.edit}
                </MenuOption>
              )}
              {isGm && (
                <MenuOption
                  icon={UsersThreeIcon}
                  disabled={busy || inLayer}
                  onClick={() => {
                    // Si la capa ya la ven jugadores, el texto de la nota les llega en el acto
                    if (layer && audienceOf(layer) !== "gm" && !window.confirm(t.confirmToLayer))
                      return;
                    run(() => addNoteToLayer(worldSlug, note.id));
                  }}
                >
                  {inLayer ? t.inLayer : t.toLayer}
                </MenuOption>
              )}
              {(own || isGm) && (
                <MenuOption
                  icon={TrashIcon}
                  disabled={busy}
                  onClick={() => {
                    if (!window.confirm(t.confirmRemoveNote)) return;
                    run(() => deleteNote(worldSlug, note.id));
                  }}
                >
                  {t.removeNote}
                </MenuOption>
              )}
            </Menu>
          </div>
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
