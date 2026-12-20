"use client";

import { PlusIcon } from "@/components/icons/plus";
import { useRouter } from "@/components/panels/panel-context";
import { type FormEvent, useState } from "react";
import { es } from "@/i18n/es";
import { MAX_DUNGEON_NAME, MAX_SIDE } from "@/lib/dungeons/limits";
import { createDungeon } from "@/server/actions/dungeons";

// Alta de una mazmorra (solo el GM): nombre y tamaño de su primer piso.
export function NewDungeonForm({ worldSlug }: { worldSlug: string }) {
  const router = useRouter();
  const [name, setName] = useState("");
  const [cols, setCols] = useState(20);
  const [rows, setRows] = useState(15);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (name.trim() === "" || creating) return;
    setError(null);
    setCreating(true);
    // Si se crea bien NO se vuelve a habilitar el formulario: se está navegando y otro envío crearía otra
    let created = false;
    try {
      const result = await createDungeon({ worldSlug, name: name.trim(), cols, rows });
      if (!result.ok) {
        setError(result.error);
        return;
      }
      created = true;
      router.push(`/w/${worldSlug}/mazmorras/${result.id}`);
    } catch {
      setError(es.dungeons.errors.failed);
    } finally {
      if (!created) setCreating(false);
    }
  };

  const sideInput = (label: string, value: number, onChange: (value: number) => void) => (
    <label className="flex flex-col gap-1 text-sm">
      <span className="text-wiki-muted">{label}</span>
      <input
        type="number"
        min={1}
        max={MAX_SIDE}
        value={value}
        onChange={(event) => onChange(event.target.valueAsNumber)}
        required
        disabled={creating}
        className="border-wiki-border bg-wiki-bg rounded-wiki w-24 border px-2 py-1 disabled:opacity-60"
      />
    </label>
  );

  return (
    <form
      onSubmit={submit}
      aria-label={es.dungeons.newDungeon}
      className="border-wiki-border bg-wiki-panel rounded-wiki flex max-w-xl flex-col gap-3 border p-4"
    >
      <h2 className="font-bold">{es.dungeons.newDungeon}</h2>
      <label className="flex flex-col gap-1 text-sm">
        <span className="text-wiki-muted">{es.dungeons.nameLabel}</span>
        <input
          value={name}
          onChange={(event) => {
            setName(event.target.value);
            setError(null);
          }}
          maxLength={MAX_DUNGEON_NAME}
          required
          disabled={creating}
          placeholder={es.dungeons.namePlaceholder}
          className="border-wiki-border bg-wiki-bg rounded-wiki placeholder:text-wiki-muted border px-2 py-1 disabled:opacity-60"
        />
      </label>
      <div className="flex flex-wrap gap-3">
        {sideInput(es.dungeons.colsLabel, cols, setCols)}
        {sideInput(es.dungeons.rowsLabel, rows, setRows)}
      </div>
      <p className="text-wiki-muted text-xs">{es.dungeons.sizeHint}</p>
      <p role="alert" className="text-wiki-danger text-xs empty:hidden">
        {error}
      </p>
      <div>
        <button
          type="submit"
          disabled={creating || name.trim() === ""}
          className="bg-wiki-accent text-wiki-bg rounded-wiki inline-flex items-center gap-1 px-3 py-1 text-sm font-bold disabled:opacity-60"
        >
          <PlusIcon size={14} /> {creating ? es.dungeons.creating : es.dungeons.create}
        </button>
      </div>
    </form>
  );
}
