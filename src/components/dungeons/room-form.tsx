"use client";

import { esDungeons } from "@/i18n/dungeons";
import { MAX_ROOM_DIM_TEXT, MAX_ROOM_NAME, MAX_ROOM_TEXT } from "@/lib/dungeons/limits";
import type { RoomField, RoomValues } from "@/lib/dungeons/room-draft";
import { confirmGenerate, roomHasContent } from "@/lib/dungeons/room-has-content";
import { DANGERS, LIGHTS, ROOM_TYPES, type Room } from "@/lib/dungeons/types";
import { RoomGenerateButtonView } from "./room-generate-button";

const t = esDungeons.roomForm;

const control = "border-wiki-border bg-wiki-bg rounded-wiki border px-2 py-1 text-sm";
const label = "text-wiki-muted text-xs tracking-wide uppercase";

type Props = {
  room: Room;
  /** Lo que muestra cada campo: lo guardado con lo escrito encima (ver `use-room-drafts.ts`). */
  values: RoomValues;
  /** Cuántos pines tiene la sala (si tiene, generar pide confirmación). */
  pinCount: number;
  /** Hay una acción del plano en curso: «Generar contenido» queda desactivado. */
  pending: boolean;
  onEdit: (field: RoomField, value: string) => void;
  /** Se dejó un campo: se guarda si cambió. */
  onSave: (field: RoomField, value: string) => void;
  onGenerate: () => void;
};

// La ficha fija de la sala elegida, editable. Cada campo se guarda al salir de él (los textos al perder el foco,
// las listas al cambiar) y solo si cambió. Si el guardado falla, lo escrito queda en el campo.
export function RoomForm({ room, values, pinCount, pending, onEdit, onSave, onGenerate }: Props) {
  // Generar reemplaza textos, medidas, peligro, luz y pines: avisa antes si la sala ya tenía algo
  const generate = () => {
    if (confirmGenerate(roomHasContent(room, pinCount), (text) => window.confirm(text)))
      onGenerate();
  };

  const text = (
    field: RoomField,
    title: string,
    maxLength: number,
    extra?: { placeholder?: string },
  ) => (
    <label className="flex flex-col gap-1">
      <span className={label}>{title}</span>
      <input
        data-room-field={field}
        value={values[field]}
        maxLength={maxLength}
        placeholder={extra?.placeholder}
        onChange={(event) => onEdit(field, event.target.value)}
        onBlur={(event) => onSave(field, event.target.value.trim())}
        onKeyDown={(event) => {
          if (event.key === "Enter") event.currentTarget.blur();
        }}
        className={control}
      />
    </label>
  );

  const area = (field: RoomField, title: string) => (
    <label className="flex flex-col gap-1">
      <span className={label}>{title}</span>
      <textarea
        data-room-field={field}
        value={values[field]}
        maxLength={MAX_ROOM_TEXT}
        rows={3}
        onChange={(event) => onEdit(field, event.target.value)}
        onBlur={(event) => onSave(field, event.target.value)}
        className={control}
      />
    </label>
  );

  const select = (
    field: RoomField,
    title: string,
    options: readonly string[],
    names: Record<string, string>,
  ) => (
    <label className="flex flex-col gap-1">
      <span className={label}>{title}</span>
      <select
        data-room-field={field}
        value={values[field]}
        onChange={(event) => onSave(field, event.target.value)}
        className={control}
      >
        {options.map((option) => (
          <option key={option} value={option}>
            {names[option]}
          </option>
        ))}
      </select>
    </label>
  );

  return (
    <form
      aria-label={t.title}
      onSubmit={(event) => event.preventDefault()}
      className="flex flex-col gap-3"
    >
      <h2 className="text-lg font-bold">{t.title}</h2>
      <RoomGenerateButtonView pending={pending} onClick={generate} />
      {text("name", t.name, MAX_ROOM_NAME, { placeholder: t.namePlaceholder })}
      {select("room_type", t.type, ROOM_TYPES, esDungeons.roomTypes)}
      {select("danger", t.danger, DANGERS, esDungeons.dangers)}
      {select("light", t.light, LIGHTS, esDungeons.lights)}
      <div className="grid grid-cols-3 gap-2">
        {text("length_text", t.length, MAX_ROOM_DIM_TEXT)}
        {text("width_text", t.width, MAX_ROOM_DIM_TEXT)}
        {text("height_text", t.height, MAX_ROOM_DIM_TEXT)}
      </div>
      <p className="text-wiki-muted -mt-2 text-xs">{t.measureHint}</p>
      {area("read_aloud", t.readAloud)}
      {area("description", t.description)}
      {area("gm_notes", t.gmNotes)}
    </form>
  );
}
