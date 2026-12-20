"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { es } from "@/i18n/es";
import { BOARD_TEMPLATES, type BoardKind, type BoardTemplate } from "@/lib/boards/types";
import { createBoard } from "@/server/actions/boards";

const t = es.boards.screen;

export function CreateBoardForm({ worldSlug }: { worldSlug: string }) {
  const router = useRouter();
  const [name, setName] = useState("");
  const [kind, setKind] = useState<BoardKind>("canvas");
  const [template, setTemplate] = useState<BoardTemplate>("blank");
  const [error, setError] = useState<string | null>(null);
  const [busy, start] = useTransition();

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    start(async () => {
      const r = await createBoard(worldSlug, {
        kind,
        name,
        template: kind === "tree" ? template : "blank",
      });
      if (!r.ok) return setError(r.error);
      router.push(`/w/${worldSlug}/tableros/${r.id}`);
    });
  };

  const field = "border-wiki-border min-h-10 rounded border bg-transparent px-2 text-sm";
  return (
    <form onSubmit={submit} className="flex flex-col gap-3 sm:max-w-md">
      <h2 className="text-lg font-semibold">{t.createTitle}</h2>
      <label className="flex flex-col gap-1 text-sm">
        {t.name}
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          maxLength={120}
          required
          className={field}
        />
      </label>
      <label className="flex flex-col gap-1 text-sm">
        {t.kind}
        <select
          value={kind}
          onChange={(e) => setKind(e.target.value as BoardKind)}
          className={field}
        >
          <option value="canvas">{t.canvas}</option>
          <option value="tree">{t.tree}</option>
        </select>
      </label>
      {kind === "tree" ? (
        <label className="flex flex-col gap-1 text-sm">
          {t.template}
          <select
            value={template}
            onChange={(e) => setTemplate(e.target.value as BoardTemplate)}
            className={field}
          >
            {BOARD_TEMPLATES.map((id) => (
              <option key={id} value={id}>
                {t.templates[id]}
              </option>
            ))}
          </select>
        </label>
      ) : null}
      {error ? (
        <p role="alert" className="text-wiki-danger text-sm">
          {error}
        </p>
      ) : null}
      <button
        type="submit"
        disabled={busy || !name.trim()}
        className="border-wiki-border min-h-10 self-start rounded border px-4 text-sm disabled:opacity-50"
      >
        {busy ? t.creating : t.create}
      </button>
    </form>
  );
}
