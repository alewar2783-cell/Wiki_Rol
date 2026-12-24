"use client";

import { useEffect, useRef, useState } from "react";
import { ToolButton } from "@/components/atlas/atlas-parts";
import { CopyIcon } from "@/components/icons/copy";
import { MinusIcon } from "@/components/icons/minus";
import { PlusIcon } from "@/components/icons/plus";
import { TrashIcon } from "@/components/icons/trash";
import { es } from "@/i18n/es";
import { drawingOf, type EditItem, holdsMap, isLoose, markOf, renameMark } from "@/lib/atlas/edit";
import { furtherFor, pointsOf, setZone, styleWall } from "@/lib/atlas/lines";
import { kindOf, lookOf, PIECE_NAMES, setLook } from "@/lib/atlas/pieces";
import type { Atlas } from "@/lib/atlas/types";

const text = es.maps.atlas.edit;
export const RESIZE_STEP = 1.12;

/** Lo elegido: su nombre, su tamaño, duplicar y quitar. */
export function SelectedPanel({
  atlas,
  items,
  naming,
  onChange,
  onResize,
  onDuplicate,
  onFurther,
  onRemove,
}: {
  atlas: Atlas;
  items: EditItem[];
  /** El lugar recién puesto: el cursor va a su nombre. */
  naming: string | null;
  onChange: (atlas: Atlas) => void;
  onResize: (factor: number) => void;
  onDuplicate: () => void;
  onFurther: (item: EditItem) => void;
  onRemove: () => void;
}) {
  const [first] = items;
  const only = items.length === 1 ? first : undefined;
  const look = only && lookOf(atlas, only);
  const wall =
    only?.kind === "muros" &&
    drawingOf(atlas.maps.find((map) => map.id === only.mapId)!)?.muros[only.index];
  const mark = only && markOf(atlas, only);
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
          <NameField
            key={`${mark.id}:${mark.name}`}
            mark={mark}
            fresh={
              naming === mark.id && (mark.name === text.newPlace || mark.name === text.newZone)
            }
            onRename={(id, name) => onChange(renameMark(atlas, id, name))}
          />
        )
      ) : (
        <h2 className="font-bold">
          {only && only.kind !== "mark" ? text.kinds[only.kind] : text.many(items.length)}
        </h2>
      )}
      {mark?.kind === "zone" && (
        <>
          <ColorField
            key={String(mark.data.color)}
            color={String(mark.data.color)}
            onPick={(color) => onChange(setZone(atlas, mark.id, { color }))}
          />
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={mark.data.libre === true}
              onChange={(event) =>
                onChange(setZone(atlas, mark.id, { libre: event.target.checked }))
              }
            />
            {text.free}
          </label>
        </>
      )}
      {only && look && (
        <LookField look={look} onPick={(next) => onChange(setLook(atlas, only, next))} />
      )}
      {only && wall && (
        <label className="flex items-center gap-2">
          <input
            type="checkbox"
            checked={wall.estilo === "castillo"}
            onChange={(event) =>
              onChange(styleWall(atlas, only, event.target.checked ? "castillo" : "piedra"))
            }
          />
          {text.castleWall}
        </label>
      )}
      {only && pointsOf(atlas, only) && (
        <p className="text-wiki-muted text-xs">
          {mark && holdsMap(atlas, mark.id) ? text.borderHint : text.shapeHint}
        </p>
      )}
      {mark && !mark.shown && <p className="text-wiki-muted text-xs">{es.maps.atlas.hidden}</p>}
      <div className="flex flex-wrap items-center gap-1">
        {(loose || only?.kind === "calles" || only?.kind === "muros") && (
          <>
            <ToolButton label={text.smaller} onClick={() => onResize(1 / RESIZE_STEP)}>
              <MinusIcon size={16} aria-hidden />
            </ToolButton>
            <ToolButton label={text.bigger} onClick={() => onResize(RESIZE_STEP)}>
              <PlusIcon size={16} aria-hidden />
            </ToolButton>
          </>
        )}
        {loose && (
          <ToolButton label={text.duplicate} onClick={onDuplicate}>
            <CopyIcon size={16} aria-hidden />
          </ToolButton>
        )}
        {!stays && (
          <button type="button" onClick={onRemove} className="btn btn-sm btn-quiet">
            <TrashIcon size={16} aria-hidden /> {text.remove}
          </button>
        )}
      </div>
      {only && furtherFor(atlas, only) && (
        <button type="button" onClick={() => onFurther(only)} className="btn btn-sm">
          {text.further}
        </button>
      )}
      {stays && <p className="text-wiki-muted text-xs">{stays}</p>}
    </>
  );
}

/** Con qué dibujo se ve, entre los de su grupo, y sus variantes. */
function LookField({
  look,
  onPick,
}: {
  look: { pieza: string; v?: number };
  onPick: (look: { pieza?: string; v?: number }) => void;
}) {
  const known = PIECE_NAMES.find((name) => name === look.pieza);
  if (!known) return null;
  return (
    <div className="flex items-end gap-2">
      <label className="flex min-w-0 flex-1 flex-col gap-1">
        <span className="text-wiki-muted text-xs">{text.look}</span>
        <select
          value={known}
          onChange={(event) => onPick({ pieza: event.target.value })}
          className="border-wiki-border bg-wiki-bg rounded-wiki border px-2 py-1"
        >
          {PIECE_NAMES.filter((name) => kindOf(name) === kindOf(known)).map((name) => (
            <option key={name} value={name}>
              {text.pieces[name]}
            </option>
          ))}
        </select>
      </label>
      <button
        type="button"
        onClick={() => onPick({ v: (look.v ?? 0) + 1 })}
        className="btn btn-sm btn-quiet"
      >
        {text.otherLook}
      </button>
    </div>
  );
}

/** Avisa recién al elegir: mientras se arrastra por la paleta cambiaría cien veces. */
function ColorField({ color, onPick }: { color: string; onPick: (color: string) => void }) {
  const inputRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const input = inputRef.current;
    if (!input) return;
    const picked = () => onPick(input.value);
    input.addEventListener("change", picked); // el `onChange` de React es el otro evento, «input»
    return () => input.removeEventListener("change", picked);
  }, [onPick]);
  return (
    <label className="flex items-center gap-2">
      <span className="text-wiki-muted text-xs">{text.color}</span>
      <input ref={inputRef} type="color" defaultValue={color} className="h-7 w-12" />
    </label>
  );
}

function NameField({
  mark,
  fresh,
  onRename,
}: {
  mark: { id: string; name: string };
  fresh: boolean;
  onRename: (markId: string, name: string) => void;
}) {
  const [name, setName] = useState(mark.name);
  const inputRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (fresh) inputRef.current?.select();
  }, [fresh]);
  const save = () => (name.trim() ? onRename(mark.id, name) : setName(mark.name));
  return (
    <label className="flex flex-col gap-1">
      <span className="text-wiki-muted text-xs">{text.name}</span>
      <input
        ref={inputRef}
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
