"use client";

import { useRef, useState } from "react";
import { es } from "@/i18n/es";
import { MAX_ROOM_DIM_TEXT, MAX_ROOM_NAME, MAX_ROOM_TEXT } from "@/lib/dungeons/limits";
import { confirmGenerate, roomHasContent } from "@/lib/dungeons/room-has-content";
import { DANGERS, LIGHTS, ROOM_TYPES, type Room } from "@/lib/dungeons/types";
import { updateRoom } from "@/server/actions/dungeons";
import { ErrorLine } from "../maps/editor-parts";
import { RoomGenerateButtonView } from "./room-generate-button";
import { useDungeonRun } from "./use-dungeon-run";

const t = es.dungeons.roomForm;

type RoomFields = Parameters<typeof updateRoom>[0];
type FieldName = Exclude<keyof RoomFields, "worldSlug" | "roomId">;

/** Los campos fijos de una sala tal como los espera `updateRoom`. */
function fieldsOf(room: Room): Omit<RoomFields, "worldSlug" | "roomId"> {
  return {
    name: room.name,
    room_type: room.roomType,
    danger: room.danger,
    light: room.light,
    length_text: room.lengthText,
    width_text: room.widthText,
    height_text: room.heightText,
    read_aloud: room.readAloud,
    description: room.description,
    gm_notes: room.gmNotes,
  };
}

const control = "border-wiki-border bg-wiki-bg rounded-wiki border px-2 py-1 text-sm";
const label = "text-wiki-muted text-xs tracking-wide uppercase";

type Props = {
  room: Room;
  worldSlug: string;
  /** Cuántos pines tiene la sala (si tiene, generar pide confirmación). */
  pinCount: number;
  /** Hay una acción del plano en curso: «Generar contenido» queda desactivado. */
  pending: boolean;
  /** Genera el contenido de la sala; dice si salió bien (los errores los muestra el aviso de la pantalla). */
  onGenerate: () => Promise<boolean>;
};

// La ficha fija de la sala elegida, editable. Cada campo se guarda al salir de él (los textos al perder el foco,
// las listas al cambiar) y solo si cambió. Si el servidor lo rechaza, el campo vuelve a lo guardado.
export function RoomForm({ room, worldSlug, pinCount, pending, onGenerate }: Props) {
  const { run, error } = useDungeonRun();
  // Sube al fallar un guardado: cambia la `key` de los campos y vuelven al valor guardado
  const [resets, setResets] = useState(0);
  const saved = fieldsOf(room);
  // Lo ya pedido que todavía no volvió en los datos: dos campos guardados seguidos no se pisan entre sí
  const requested = useRef<Partial<typeof saved>>({});

  const save = async (field: FieldName, value: string) => {
    const effective = { ...saved, ...requested.current };
    if (value === effective[field]) return;
    requested.current = { ...requested.current, [field]: value };
    const result = await run(() =>
      updateRoom({ worldSlug, roomId: room.id, ...effective, [field]: value }),
    );
    if (!result.ok) {
      const rest = { ...requested.current };
      delete rest[field];
      requested.current = rest;
      setResets((count) => count + 1);
    }
  };

  // Generar reemplaza textos, medidas, peligro, luz y pines: avisa antes si la sala ya tenía algo
  const generate = async () => {
    if (!confirmGenerate(roomHasContent(room, pinCount), (text) => window.confirm(text))) return;
    if (await onGenerate()) {
      // Lo guardado cambió por fuera de los campos: se sueltan los pedidos viejos y se rearman los campos
      requested.current = {};
      setResets((count) => count + 1);
    }
  };

  const fieldKey = (field: FieldName) => `${room.id}:${field}:${saved[field]}:${resets}`;

  const text = (
    field: FieldName,
    title: string,
    maxLength: number,
    extra?: { placeholder?: string },
  ) => (
    <label className="flex flex-col gap-1">
      <span className={label}>{title}</span>
      <input
        key={fieldKey(field)}
        data-room-field={field}
        defaultValue={saved[field]}
        maxLength={maxLength}
        placeholder={extra?.placeholder}
        onBlur={(event) => void save(field, event.target.value.trim())}
        onKeyDown={(event) => {
          if (event.key === "Enter") event.currentTarget.blur();
        }}
        className={control}
      />
    </label>
  );

  const area = (field: FieldName, title: string) => (
    <label className="flex flex-col gap-1">
      <span className={label}>{title}</span>
      <textarea
        key={fieldKey(field)}
        data-room-field={field}
        defaultValue={saved[field]}
        maxLength={MAX_ROOM_TEXT}
        rows={3}
        onBlur={(event) => void save(field, event.target.value)}
        className={control}
      />
    </label>
  );

  const select = (
    field: FieldName,
    title: string,
    options: readonly string[],
    names: Record<string, string>,
  ) => (
    <label className="flex flex-col gap-1">
      <span className={label}>{title}</span>
      <select
        key={fieldKey(field)}
        data-room-field={field}
        defaultValue={saved[field]}
        onChange={(event) => void save(field, event.target.value)}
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
      <RoomGenerateButtonView pending={pending} onClick={() => void generate()} />
      {text("name", t.name, MAX_ROOM_NAME, { placeholder: t.namePlaceholder })}
      {select("room_type", t.type, ROOM_TYPES, es.dungeons.roomTypes)}
      {select("danger", t.danger, DANGERS, es.dungeons.dangers)}
      {select("light", t.light, LIGHTS, es.dungeons.lights)}
      <div className="grid grid-cols-3 gap-2">
        {text("length_text", t.length, MAX_ROOM_DIM_TEXT)}
        {text("width_text", t.width, MAX_ROOM_DIM_TEXT)}
        {text("height_text", t.height, MAX_ROOM_DIM_TEXT)}
      </div>
      <p className="text-wiki-muted -mt-2 text-xs">{t.measureHint}</p>
      {area("read_aloud", t.readAloud)}
      {area("description", t.description)}
      {area("gm_notes", t.gmNotes)}
      <ErrorLine message={error} />
    </form>
  );
}
