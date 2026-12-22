"use client";

import { useState } from "react";
import { es } from "@/i18n/es";
import type { DocAbility } from "@/lib/doc-import/cards";
import { normalizar } from "@/lib/obsidian-import/texto.mjs";
import {
  addAbilityCategory,
  createAbility,
  deleteAbility,
  updateAbility,
} from "@/server/actions/abilities";

// Las habilidades que se encontraron en el texto de una ficha: el archivo `wikirol-ficha` no las lleva,
// así que se agregan de a una con las mismas acciones que el botón «Nueva habilidad».

const t = es.docImport;

type Row = DocAbility & { picked: boolean; exists: boolean };

export function useDocAbilities({
  worldSlug,
  sheetId,
  existing,
}: {
  worldSlug: string;
  sheetId: string;
  existing: string[];
}) {
  const [rows, setRows] = useState<Row[]>([]);
  const [created, setCreated] = useState<string[]>([]);
  const [progress, setProgress] = useState<{ at: number; total: number } | null>(null);
  const [failed, setFailed] = useState(false);

  function load(found: DocAbility[]) {
    const names = new Set(existing.map(normalizar));
    setRows(
      found.map((ability) => {
        const exists = names.has(normalizar(ability.name));
        return { ...ability, exists, picked: !exists };
      }),
    );
    setCreated([]);
    setFailed(false);
  }

  const toggle = (index: number) =>
    setRows((current) =>
      current.map((row, i) => (i === index ? { ...row, picked: !row.picked } : row)),
    );

  /** Agrega las marcadas. Las que fallan quedan en la lista, para reintentar sin duplicar. */
  async function send() {
    const picked = rows.filter((row) => row.picked);
    if (picked.length === 0 || progress) return;
    setFailed(false);
    const done: string[] = [];
    const left: Row[] = [];
    setProgress({ at: 0, total: picked.length });
    try {
      for (const category of new Set(picked.flatMap((row) => (row.category ? [row.category] : []))))
        await addAbilityCategory({ worldSlug, sheetId, category });
    } catch {
      // La categoría también se crea al guardar la habilidad
    }
    for (const [index, row] of picked.entries()) {
      setProgress({ at: index + 1, total: picked.length });
      let id: string | undefined;
      try {
        const made = await createAbility({ worldSlug, sheetId, name: row.name });
        id = made.ok ? (made.id ?? undefined) : undefined;
        const saved =
          id !== undefined &&
          (
            await updateAbility({
              worldSlug,
              id,
              patch: { category: row.category, description: row.description, level: row.level },
            })
          ).ok;
        if (!saved) throw new Error("ability");
        done.push(id!);
      } catch {
        // A medio crear: se quita, así al reintentar no queda repetida
        if (id) await deleteAbility({ worldSlug, id }).catch(() => undefined);
        left.push(row);
      }
    }
    setCreated((current) => [...current, ...done]);
    setRows(left);
    setFailed(left.length > 0);
    setProgress(null);
  }

  async function removeCreated() {
    setProgress({ at: 0, total: created.length });
    const left: string[] = [];
    for (const id of created) {
      const outcome = await deleteAbility({ worldSlug, id }).catch(() => null);
      if (!outcome?.ok) left.push(id);
    }
    setCreated(left);
    setProgress(null);
  }

  return { rows, created, progress, failed, load, toggle, send, removeCreated };
}

export function DocAbilities({
  state,
  disabled,
}: {
  state: ReturnType<typeof useDocAbilities>;
  disabled: boolean;
}) {
  const { rows, created, progress, failed } = state;
  if (rows.length === 0 && created.length === 0) return null;
  const picked = rows.filter((row) => row.picked).length;
  const busy = disabled || progress !== null;
  return (
    <section aria-labelledby="doc-abilities" className="flex flex-col gap-2">
      <h3 id="doc-abilities" className="text-sm font-semibold">
        {t.abilitiesTitle}
        {rows.length > 0 && <span className="text-wiki-muted font-normal"> ({rows.length})</span>}
      </h3>
      <p role="status" className="text-wiki-muted text-sm empty:hidden">
        {progress
          ? t.addingAbilities(progress.at, progress.total)
          : created.length > 0
            ? t.addedAbilities(created.length)
            : null}
      </p>
      {failed && (
        <p role="alert" className="text-wiki-danger text-sm">
          {t.abilitiesFailed}
        </p>
      )}
      {rows.length > 0 && (
        <>
          <p className="text-wiki-muted text-xs">{t.abilitiesHint}</p>
          <ul className="border-wiki-border rounded-wiki max-h-96 overflow-y-auto border px-3">
            {rows.map((row, index) => (
              <li key={index} className="border-wiki-border border-b py-2 last:border-b-0">
                <label className="flex items-start gap-2 text-sm">
                  <input
                    type="checkbox"
                    className="mt-1 size-5 shrink-0"
                    checked={row.picked}
                    disabled={busy}
                    onChange={() => state.toggle(index)}
                  />
                  <span className="min-w-0 flex-1">
                    <span className="block font-medium break-words">{row.name}</span>
                    <span className="text-wiki-muted line-clamp-2 text-xs break-words">
                      {[row.category, row.description].filter(Boolean).join(" · ")}
                    </span>
                    {row.exists && (
                      <span className="text-wiki-warning block text-xs">{t.abilityExists}</span>
                    )}
                  </span>
                </label>
              </li>
            ))}
          </ul>
          <button
            type="button"
            className="btn self-start"
            disabled={busy || picked === 0}
            onClick={() => void state.send()}
          >
            {t.addAbilities(picked)}
          </button>
        </>
      )}
      {created.length > 0 && (
        <button
          type="button"
          className="btn btn-quiet btn-sm self-start"
          disabled={busy}
          onClick={() => void state.removeCreated()}
        >
          {t.removeAbilities}
        </button>
      )}
    </section>
  );
}
