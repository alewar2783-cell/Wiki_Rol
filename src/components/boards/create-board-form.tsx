"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { PlusIcon } from "@/components/icons/plus";
import { SquaresFourIcon } from "@/components/icons/squares-four";
import { TreeStructureIcon } from "@/components/icons/tree-structure";
import { UsersThreeIcon } from "@/components/icons/users-three";
import { es } from "@/i18n/es";
import { type Starter, STARTERS } from "@/lib/boards/starters";
import { createBoardFromStarter } from "@/server/actions/boards";

const t = es.boards.screen;
const starters = es.boards.starters;
const ICONS = {
  blank: SquaresFourIcon,
  family: TreeStructureIcon,
  factions: SquaresFourIcon,
  party: UsersThreeIcon,
};

/** La tarjeta «Nuevo»: al tocarla ofrece empezar en blanco o con una plantilla. */
export function CreateBoardForm({ worldSlug }: { worldSlug: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [starter, setStarter] = useState<Starter>("blank");
  const [error, setError] = useState<string | null>(null);
  const [busy, start] = useTransition();

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    start(async () => {
      const r = await createBoardFromStarter(worldSlug, { starter, name });
      if (!r.ok) return setError(r.error);
      router.push(`/w/${worldSlug}/tableros/${r.id}`);
    });
  };

  return (
    <div className="flex flex-col gap-3">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        className="btn btn-primary self-start"
      >
        <PlusIcon size={18} aria-hidden /> {t.new}
      </button>
      {open ? (
        <form
          onSubmit={submit}
          aria-label={t.createTitle}
          className="border-wiki-border rounded-wiki flex flex-col gap-3 border p-3"
        >
          <fieldset className="grid grid-cols-[repeat(auto-fill,minmax(14rem,1fr))] gap-2">
            <legend className="t-label mb-1.5">{t.startWith}</legend>
            {STARTERS.map((id) => {
              const Icon = ICONS[id];
              return (
                <label
                  key={id}
                  className="border-wiki-border rounded-wiki hover:bg-wiki-hover has-checked:border-wiki-accent has-checked:bg-wiki-selected flex min-h-14 cursor-pointer items-center gap-2.5 border px-3 py-2"
                >
                  <input
                    type="radio"
                    name="starter"
                    value={id}
                    checked={starter === id}
                    onChange={() => setStarter(id)}
                    className="accent-wiki-accent"
                  />
                  <Icon size={20} className="text-wiki-muted shrink-0" aria-hidden />
                  <span className="min-w-0">
                    <span className="block text-sm font-semibold">{starters[id].title}</span>
                    <span className="text-wiki-muted block text-xs">{starters[id].note}</span>
                  </span>
                </label>
              );
            })}
          </fieldset>
          <label className="flex flex-col gap-1 text-sm sm:max-w-md">
            {t.name}
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={120}
              required
              className="border-wiki-border min-h-11 rounded border bg-transparent px-2 text-sm"
            />
          </label>
          {error ? (
            <p role="alert" className="text-wiki-danger text-sm">
              {error}
            </p>
          ) : null}
          <button
            type="submit"
            disabled={busy || !name.trim()}
            className="btn btn-primary self-start disabled:opacity-50"
          >
            {busy ? t.creating : t.create}
          </button>
        </form>
      ) : null}
    </div>
  );
}
