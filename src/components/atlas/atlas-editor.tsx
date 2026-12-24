"use client";

import { useRouter } from "next/navigation";
import { type KeyboardEvent, type ReactNode, useEffect, useMemo, useRef, useState } from "react";
import {
  AtlasControls,
  AtlasLoadFailed,
  AtlasSearch,
  AtlasTrail,
} from "@/components/atlas/atlas-parts";
import { useEditSession } from "@/components/atlas/use-edit-session";
import { VersionList } from "@/components/atlas/version-list";
import { ArrowUUpLeftIcon } from "@/components/icons/arrow-u-up-left";
import { ArrowUUpRightIcon } from "@/components/icons/arrow-u-up-right";
import { ClockCounterClockwiseIcon } from "@/components/icons/clock-counter-clockwise";
import { CopyIcon } from "@/components/icons/copy";
import { MinusIcon } from "@/components/icons/minus";
import { PlusIcon } from "@/components/icons/plus";
import { TrashIcon } from "@/components/icons/trash";
import { es } from "@/i18n/es";
import {
  duplicateItems,
  type EditItem,
  holdsMap,
  isLoose,
  markOf,
  removeItems,
  renameMark,
  resizeItems,
} from "@/lib/atlas/edit";
import type { EditSession, OpenAtlas, SessionState } from "@/lib/atlas/edit-session";
import type { EditTool } from "@/lib/atlas/edit-tool";
import type { Atlas } from "@/lib/atlas/types";
import type { AtlasView } from "@/lib/atlas/view";
import { restoreAtlasVersion } from "@/server/actions/atlas";

const text = es.maps.atlas.edit;
const STEP = 1.12;

/** Editar un atlas adentro de la wiki. Solo para el GM, y solo con mouse: en un celular dice que hace falta una computadora. */
export function AtlasEditor({
  opened,
  mapId,
  worldId,
  worldSlug,
}: {
  opened: OpenAtlas;
  mapId: string;
  worldId: string;
  worldSlug: string;
}) {
  const router = useRouter();
  const { session, state } = useEditSession(worldId, mapId, opened);
  const { atlas } = state;
  const [chosen, setItems] = useState<EditItem[]>([]);
  // Deshacer o traer lo último puede llevarse una marca elegida
  const items = useMemo(
    () => chosen.filter((item) => item.kind !== "mark" || markOf(atlas, item)),
    [atlas, chosen],
  );
  const [trail, setTrail] = useState<string[]>([]);
  const [failed, setFailed] = useState(false);
  const [showVersions, setShowVersions] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const viewRef = useRef<AtlasView | null>(null);
  const toolRef = useRef<EditTool | null>(null);
  const latest = useRef({ atlas, items });
  useEffect(() => {
    latest.current = { atlas, items };
    toolRef.current?.sync(atlas, items);
    viewRef.current?.update(atlas);
  }, [atlas, items]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let cancelled = false;
    void Promise.all([import("@/lib/atlas/view"), import("@/lib/atlas/edit-tool")]).then(
      ([{ createAtlasView }, { createEditTool }]) => {
        if (cancelled) return;
        viewRef.current = createAtlasView(canvas, {
          atlas: latest.current.atlas,
          worldSlug,
          onPick: () => {},
          onTrail: setTrail,
          onFail: () => setFailed(true),
          tool: (stage) =>
            (toolRef.current = createEditTool(stage, latest.current.atlas, {
              onSelect: setItems,
              onChange: (next) => session.change(next),
            })),
        });
        toolRef.current?.sync(latest.current.atlas, latest.current.items);
      },
    );
    return () => {
      cancelled = true;
      viewRef.current?.destroy();
      viewRef.current = null;
      toolRef.current = null;
      setItems([]); // al volver, el atlas puede ser otro
    };
  }, [session, worldSlug]);

  // Un trazo se elige por su lugar en la lista: si la lista cambió por otro lado, puede ser otro
  const keepMarks = () => setItems((now) => now.filter((item) => item.kind === "mark"));
  const undo = () => {
    keepMarks();
    session.undo();
  };
  const redo = () => {
    keepMarks();
    session.redo();
  };
  const remove = () => {
    const next = removeItems(atlas, items);
    if (next === atlas) return;
    setItems([]);
    session.change(next);
  };
  const resize = (factor: number) => session.change(resizeItems(atlas, items, factor));
  const duplicate = () => {
    const copy = duplicateItems(atlas, items, viewRef.current?.offset() ?? [20, 20], (id) =>
      viewRef.current ? viewRef.current.scaleOf(id) : 1,
    );
    if (copy.items.length === 0) return;
    session.change(copy.atlas);
    setItems(copy.items);
  };

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.target instanceof HTMLInputElement) return;
    const key = event.key.toLowerCase();
    const control = event.ctrlKey || event.metaKey;
    const action =
      control && key === "z"
        ? event.shiftKey
          ? redo
          : undo
        : control && key === "y"
          ? redo
          : control && key === "d"
            ? duplicate
            : control
              ? undefined
              : key === "delete" || key === "backspace"
                ? remove
                : key === "escape"
                  ? () => setItems([])
                  : key === "]"
                    ? () => resize(STEP)
                    : key === "["
                      ? () => resize(1 / STEP)
                      : undefined;
    if (!action) return;
    event.preventDefault();
    action();
  };

  const leave = async () => {
    // Si algo no se pudo guardar, se queda: la barra dice por qué
    if (!(await session.flush()) && session.getState().status !== "gone") return;
    router.push(`/w/${worldSlug}/mapas/${mapId}`);
    router.refresh(); // el visor tiene que pedir el atlas otra vez
  };

  const current = atlas.maps.find((map) => map.id === (trail.at(-1) ?? mapId));
  const restore = async (versionId: string) => {
    if (!(await session.flush())) return null;
    const result = await restoreAtlasVersion(versionId);
    if (!result.ok) return result.error;
    setItems([]);
    await session.takeTheirs();
    return null;
  };

  return (
    <>
      <div className="flex flex-col items-start gap-3 p-4 md:pointer-fine:hidden">
        <p>{text.onlyDesktop}</p>
        <button type="button" onClick={() => void leave()} className="btn">
          {text.backToMap}
        </button>
      </div>
      <div className="hidden min-h-0 flex-1 flex-col md:pointer-fine:flex" onKeyDown={onKeyDown}>
        <div
          role="toolbar"
          aria-label={text.open}
          className="border-wiki-border flex flex-wrap items-center gap-1 border-b px-4 pb-2"
        >
          <ToolButton label={text.undo} disabled={!state.canUndo} onClick={undo}>
            <ArrowUUpLeftIcon size={16} aria-hidden />
          </ToolButton>
          <ToolButton label={text.redo} disabled={!state.canRedo} onClick={redo}>
            <ArrowUUpRightIcon size={16} aria-hidden />
          </ToolButton>
          <button
            type="button"
            aria-expanded={showVersions}
            onClick={() => setShowVersions((now) => !now)}
            className="btn btn-sm btn-quiet"
          >
            <ClockCounterClockwiseIcon size={16} aria-hidden /> {text.versions}
          </button>
          <p role="status" className="text-wiki-muted ml-auto text-sm">
            {text.status[state.status]} {state.error}
          </p>
          {state.status === "failed" && (
            <button type="button" onClick={() => void session.flush()} className="btn btn-sm">
              {text.retry}
            </button>
          )}
          <button type="button" onClick={() => void leave()} className="btn btn-sm btn-primary">
            {text.done}
          </button>
        </div>

        <div className="relative isolate min-h-0 flex-1 overflow-hidden">
          <canvas
            ref={canvasRef}
            tabIndex={0}
            role="application"
            aria-label={es.maps.atlas.canvasLabel(
              atlas.maps.find((map) => map.id === atlas.root)?.name ?? "",
            )}
            className="absolute inset-0 h-full w-full touch-none"
          />
          <div className="pointer-events-none absolute inset-x-2 top-2 flex flex-wrap items-start gap-2">
            <AtlasSearch
              atlas={atlas}
              onPick={({ mapId: at, mark }) => {
                viewRef.current?.goToMark(at, mark.id);
                setItems([{ mapId: at, kind: "mark", id: mark.id }]);
              }}
            />
            <AtlasTrail atlas={atlas} trail={trail} onGo={(id) => viewRef.current?.goToMap(id)} />
          </div>

          <div className="absolute bottom-2 left-2 flex max-h-[80%] w-72 max-w-[calc(100%-5rem)] flex-col gap-2">
            {state.status === "conflict" && (
              <Conflict session={session} state={state} onChosen={() => setItems([])} />
            )}
            {showVersions && current && (
              <VersionList
                key={current.id}
                map={current}
                onRestore={restore}
                onClose={() => setShowVersions(false)}
              />
            )}
            <div className="wiki-float bg-wiki-bg! rounded-wiki flex flex-col gap-2 overflow-y-auto p-3 text-sm">
              {items.length === 0 ? (
                <>
                  <p>{text.hint}</p>
                  <p className="text-wiki-muted text-xs">{text.secret}</p>
                </>
              ) : (
                <Selected
                  atlas={atlas}
                  items={items}
                  onRename={(id, name) => session.change(renameMark(atlas, id, name))}
                  onResize={resize}
                  onDuplicate={duplicate}
                  onRemove={remove}
                />
              )}
            </div>
          </div>

          <AtlasControls onView={(use) => viewRef.current && use(viewRef.current)} />
          {failed && <AtlasLoadFailed onClose={() => setFailed(false)} />}
        </div>
      </div>
    </>
  );
}

function ToolButton({
  label,
  children,
  ...props
}: {
  label: string;
  disabled?: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      className="btn btn-sm btn-quiet"
      {...props}
    >
      {children}
    </button>
  );
}

/** Otro cambió el mapa: hay que elegir. Hasta entonces no se guarda nada. */
function Conflict({
  session,
  state,
  onChosen,
}: {
  session: EditSession;
  state: SessionState;
  onChosen: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const names = state.conflicts.flatMap(
    (id) => state.atlas.maps.find((map) => map.id === id)?.name ?? [],
  );
  const run = async (choose: () => Promise<void>) => {
    setBusy(true);
    onChosen();
    await choose();
    setBusy(false);
  };
  return (
    <div
      role="alert"
      className="wiki-float bg-wiki-bg! rounded-wiki flex flex-col gap-2 p-3 text-sm"
    >
      <p className="font-bold">{text.conflict(names)}</p>
      <p>{text.conflictHint}</p>
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          disabled={busy}
          onClick={() => void run(() => session.takeTheirs())}
          className="btn btn-sm"
        >
          {text.takeTheirs}
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={() => void run(() => session.keepMine())}
          className="btn btn-sm"
        >
          {text.keepMine}
        </button>
      </div>
    </div>
  );
}

/** Lo elegido: su nombre, su tamaño, duplicar y quitar. */
function Selected({
  atlas,
  items,
  onRename,
  onResize,
  onDuplicate,
  onRemove,
}: {
  atlas: Atlas;
  items: EditItem[];
  onRename: (markId: string, name: string) => void;
  onResize: (factor: number) => void;
  onDuplicate: () => void;
  onRemove: () => void;
}) {
  const [first] = items;
  const mark = items.length === 1 && first ? markOf(atlas, first) : undefined;
  const loose = items.every((item) => isLoose(atlas, item));
  const stays =
    mark?.kind === "island"
      ? text.islandStays
      : mark && holdsMap(atlas, mark.id)
        ? text.stays
        : null;
  return (
    <>
      {mark ? (
        mark.page ? (
          <div>
            <h2 className="font-bold break-words">{mark.name}</h2>
            <p className="text-wiki-muted text-xs">{text.pageName}</p>
          </div>
        ) : (
          <NameField key={`${mark.id}:${mark.name}`} mark={mark} onRename={onRename} />
        )
      ) : (
        <h2 className="font-bold">
          {items.length === 1 && first && first.kind !== "mark"
            ? text.kinds[first.kind]
            : text.many(items.length)}
        </h2>
      )}
      {mark && !mark.shown && <p className="text-wiki-muted text-xs">{es.maps.atlas.hidden}</p>}
      <div className="flex flex-wrap items-center gap-1">
        {loose && (
          <>
            <ToolButton label={text.smaller} onClick={() => onResize(1 / STEP)}>
              <MinusIcon size={16} aria-hidden />
            </ToolButton>
            <ToolButton label={text.bigger} onClick={() => onResize(STEP)}>
              <PlusIcon size={16} aria-hidden />
            </ToolButton>
            <ToolButton label={text.duplicate} onClick={onDuplicate}>
              <CopyIcon size={16} aria-hidden />
            </ToolButton>
          </>
        )}
        {!stays && (
          <button type="button" onClick={onRemove} className="btn btn-sm btn-quiet">
            <TrashIcon size={16} aria-hidden /> {text.remove}
          </button>
        )}
      </div>
      {stays && <p className="text-wiki-muted text-xs">{stays}</p>}
    </>
  );
}

function NameField({
  mark,
  onRename,
}: {
  mark: { id: string; name: string };
  onRename: (markId: string, name: string) => void;
}) {
  const [name, setName] = useState(mark.name);
  const save = () => (name.trim() ? onRename(mark.id, name) : setName(mark.name));
  return (
    <label className="flex flex-col gap-1">
      <span className="text-wiki-muted text-xs">{text.name}</span>
      <input
        value={name}
        maxLength={120}
        onChange={(event) => setName(event.target.value)}
        onBlur={save}
        onKeyDown={(event) => {
          if (event.key === "Enter") event.currentTarget.blur();
          if (event.key === "Escape") setName(mark.name);
        }}
        className="border-wiki-border bg-wiki-bg rounded-wiki w-full border px-2 py-1"
      />
    </label>
  );
}
