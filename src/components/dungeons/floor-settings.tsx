"use client";

import { ArrowDownIcon } from "@/components/icons/arrow-down";
import { ArrowUpIcon } from "@/components/icons/arrow-up";
import { PlusIcon } from "@/components/icons/plus";
import { TrashIcon } from "@/components/icons/trash";
import { usePathname, useRouter } from "@/components/panels/panel-context";
import { useState } from "react";
import { esDungeons } from "@/i18n/dungeons";
import { MAX_FLOOR_NAME, MAX_SIDE } from "@/lib/dungeons/limits";
import type { Floor } from "@/lib/dungeons/types";
import { createFloor, deleteFloor, moveFloor, updateFloor } from "@/server/actions/dungeons";
import { ErrorLine } from "../maps/editor-parts";
import { useDungeonRun } from "./use-dungeon-run";

const t = esDungeons.floorSettings;

type Props = {
  worldSlug: string;
  dungeonId: string;
  floors: Floor[];
  floor: Floor;
  /** Salas del piso actual (para avisar qué se pierde al borrarlo). */
  roomCount: number;
};

const control = "border-wiki-border bg-wiki-bg rounded-wiki border px-2 py-1 text-sm";
const label = "text-wiki-muted text-xs tracking-wide uppercase";
const smallButton =
  "border-wiki-border bg-wiki-panel hover:bg-wiki-canvas rounded-wiki inline-flex items-center gap-1 border px-2 py-1 text-sm disabled:opacity-40";

const toSide = (value: string) => Number.parseInt(value, 10);

// Ajustes del piso actual (nombre, tamaño, orden, borrado) y alta de un piso nuevo. Cada campo se guarda al salir
// de él, solo si cambió. Cambiar de piso es cambiar `?piso=`.
export function FloorSettings({ worldSlug, dungeonId, floors, floor, roomCount }: Props) {
  const router = useRouter();
  const pathname = usePathname();
  const { run, error, pending } = useDungeonRun();
  const [resets, setResets] = useState(0);
  const index = floors.findIndex((one) => one.id === floor.id);

  const goTo = (floorId: string | null) =>
    router.push(floorId ? `${pathname}?piso=${floorId}` : pathname);

  const save = async (next: { name: string; cols: number; rows: number }) => {
    if (next.name === floor.name && next.cols === floor.cols && next.rows === floor.rows) return;
    // Achicar pierde la niebla pintada y las fichas de la parte que se saca, en todas las partidas (Z-43): se avisa antes
    const sides = [next.cols, next.rows];
    const resized = next.cols < floor.cols || next.rows < floor.rows;
    const valid = sides.every((side) => side >= 1 && side <= MAX_SIDE);
    if (resized && valid && !window.confirm(t.resizeConfirm)) {
      setResets((count) => count + 1);
      return;
    }
    const result = await run(() => updateFloor({ worldSlug, floorId: floor.id, ...next }));
    // Un valor rechazado (nombre vacío, grilla que dejaría una sala afuera…) vuelve a lo guardado
    if (!result.ok) setResets((count) => count + 1);
  };

  const move = (direction: "up" | "down") =>
    void run(() => moveFloor({ worldSlug, floorId: floor.id, direction }));

  const remove = async () => {
    if (!window.confirm(t.deleteConfirm(floor.name, roomCount))) return;
    const result = await run(() => deleteFloor({ worldSlug, floorId: floor.id }));
    if (result.ok) goTo(floors.find((one) => one.id !== floor.id)?.id ?? null);
  };

  return (
    <section aria-label={t.title} className="flex flex-col gap-3 text-sm">
      <h3 className="text-wiki-muted text-xs font-bold tracking-wide uppercase">{t.current}</h3>
      <div
        key={`${floor.id}:${floor.name}:${floor.cols}:${floor.rows}:${resets}`}
        className="flex flex-col gap-2"
      >
        <label className="flex flex-col gap-1">
          <span className={label}>{t.name}</span>
          <input
            data-floor-field="name"
            defaultValue={floor.name}
            maxLength={MAX_FLOOR_NAME}
            onBlur={(event) =>
              void save({ name: event.target.value.trim(), cols: floor.cols, rows: floor.rows })
            }
            onKeyDown={(event) => {
              if (event.key === "Enter") event.currentTarget.blur();
            }}
            className={control}
          />
        </label>
        <div className="grid grid-cols-2 gap-2">
          {(["cols", "rows"] as const).map((side) => (
            <label key={side} className="flex flex-col gap-1">
              <span className={label}>{t[side]}</span>
              <input
                data-floor-field={side}
                type="number"
                min={1}
                max={MAX_SIDE}
                defaultValue={floor[side]}
                onBlur={(event) =>
                  void save({
                    name: floor.name,
                    cols: floor.cols,
                    rows: floor.rows,
                    [side]: toSide(event.target.value),
                  })
                }
                onKeyDown={(event) => {
                  if (event.key === "Enter") event.currentTarget.blur();
                }}
                className={control}
              />
            </label>
          ))}
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          data-floor-action="up"
          disabled={pending || index <= 0}
          onClick={() => move("up")}
          className={smallButton}
        >
          <ArrowUpIcon size={14} aria-hidden /> {t.moveUp}
        </button>
        <button
          type="button"
          data-floor-action="down"
          disabled={pending || index === floors.length - 1}
          onClick={() => move("down")}
          className={smallButton}
        >
          <ArrowDownIcon size={14} aria-hidden /> {t.moveDown}
        </button>
        <button
          type="button"
          data-floor-action="delete"
          disabled={pending || floors.length <= 1}
          onClick={() => void remove()}
          className="border-wiki-danger text-wiki-danger rounded-wiki inline-flex items-center gap-1 border px-2 py-1 text-sm disabled:opacity-40"
        >
          <TrashIcon size={14} aria-hidden /> {t.delete}
        </button>
      </div>
      {floors.length <= 1 && <p className="text-wiki-muted text-xs">{t.onlyFloor}</p>}
      <ErrorLine message={error} />

      <NewFloorForm
        key={floors.length}
        worldSlug={worldSlug}
        dungeonId={dungeonId}
        defaultName={t.defaultName(floors.length + 1)}
        cols={floor.cols}
        rows={floor.rows}
        onCreated={goTo}
      />
    </section>
  );
}

// Un piso nuevo: nombre y tamaño (por defecto, los del piso actual). Al crearlo se abre ese piso.
export function NewFloorForm({
  worldSlug,
  dungeonId,
  defaultName,
  cols,
  rows,
  onCreated,
}: {
  worldSlug: string;
  dungeonId: string;
  defaultName: string;
  cols: number;
  rows: number;
  onCreated: (floorId: string | null) => void;
}) {
  const { run, error, pending } = useDungeonRun();
  const [name, setName] = useState(defaultName);
  const [width, setWidth] = useState(String(cols));
  const [height, setHeight] = useState(String(rows));

  const add = async () => {
    const result = await run(() =>
      createFloor({
        worldSlug,
        dungeonId,
        name: name.trim(),
        cols: toSide(width),
        rows: toSide(height),
      }),
    );
    if (result.ok && result.id) onCreated(result.id);
  };

  return (
    <form
      aria-label={t.addTitle}
      onSubmit={(event) => {
        event.preventDefault();
        void add();
      }}
      className="border-wiki-border flex flex-col gap-2 border-t pt-3"
    >
      <h3 className="text-wiki-muted text-xs font-bold tracking-wide uppercase">{t.addTitle}</h3>
      <input
        aria-label={t.name}
        data-new-floor="name"
        value={name}
        maxLength={MAX_FLOOR_NAME}
        onChange={(event) => setName(event.target.value)}
        className={control}
      />
      <div className="grid grid-cols-2 gap-2">
        <input
          aria-label={t.cols}
          data-new-floor="cols"
          type="number"
          min={1}
          max={MAX_SIDE}
          value={width}
          onChange={(event) => setWidth(event.target.value)}
          className={control}
        />
        <input
          aria-label={t.rows}
          data-new-floor="rows"
          type="number"
          min={1}
          max={MAX_SIDE}
          value={height}
          onChange={(event) => setHeight(event.target.value)}
          className={control}
        />
      </div>
      <button
        type="submit"
        data-floor-action="add"
        disabled={pending}
        className={`${smallButton} self-start`}
      >
        <PlusIcon size={14} aria-hidden /> {t.add}
      </button>
      <ErrorLine message={error} />
    </form>
  );
}
