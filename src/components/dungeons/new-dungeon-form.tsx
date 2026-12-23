"use client";

import { PlusIcon } from "@/components/icons/plus";
import { useRouter } from "@/components/panels/panel-context";
import { type FormEvent, useState } from "react";
import { esDungeons } from "@/i18n/dungeons";
import { MAX_DUNGEON_NAME, MAX_SIDE } from "@/lib/dungeons/limits";
import { createDungeon } from "@/server/actions/dungeons";

const field =
  "border-wiki-glass-line-strong bg-wiki-control rounded-wiki placeholder:text-wiki-muted h-11 border px-2.5 disabled:opacity-60 md:h-9";

/** El título de la pantalla del GM con su botón «Nueva mazmorra», que despliega el alta. */
export function DungeonsHeader({ worldSlug }: { worldSlug: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-display text-wiki-title text-[34px] leading-[1.1] font-bold">
          {esDungeons.title}
        </h1>
        <button
          type="button"
          aria-expanded={open}
          onClick={() => setOpen(!open)}
          className="btn btn-primary btn-sm max-md:h-11"
        >
          <PlusIcon size={15} /> {esDungeons.newDungeon}
        </button>
      </header>
      {open && <NewDungeonForm worldSlug={worldSlug} />}
    </>
  );
}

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
      setError(esDungeons.errors.failed);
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
        className={`${field} w-24`}
      />
    </label>
  );

  return (
    <form
      onSubmit={submit}
      aria-label={esDungeons.newDungeon}
      className="wiki-glass flex max-w-xl flex-col gap-3 p-4"
    >
      <h2 className="font-bold">{esDungeons.newDungeon}</h2>
      <label className="flex flex-col gap-1 text-sm">
        <span className="text-wiki-muted">{esDungeons.nameLabel}</span>
        <input
          value={name}
          onChange={(event) => {
            setName(event.target.value);
            setError(null);
          }}
          maxLength={MAX_DUNGEON_NAME}
          required
          autoFocus
          disabled={creating}
          placeholder={esDungeons.namePlaceholder}
          className={field}
        />
      </label>
      <div className="flex flex-wrap gap-3">
        {sideInput(esDungeons.colsLabel, cols, setCols)}
        {sideInput(esDungeons.rowsLabel, rows, setRows)}
      </div>
      <p className="text-wiki-muted text-xs">{esDungeons.sizeHint}</p>
      <p role="alert" className="text-wiki-danger text-xs empty:hidden">
        {error}
      </p>
      <div>
        <button
          type="submit"
          disabled={creating || name.trim() === ""}
          className="btn btn-primary max-md:h-11"
        >
          <PlusIcon size={14} /> {creating ? esDungeons.creating : esDungeons.create}
        </button>
      </div>
    </form>
  );
}
