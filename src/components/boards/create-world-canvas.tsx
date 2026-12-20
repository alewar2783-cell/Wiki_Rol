"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { es } from "@/i18n/es";
import { createBoard } from "@/server/actions/boards";

// Crea el lienzo del mundo (un lienzo con el nombre del mundo). Nace visible solo para el GM, como todo tablero.
export function CreateWorldCanvas({ worldSlug, name }: { worldSlug: string; name: string }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [busy, start] = useTransition();
  return (
    <>
      <button
        type="button"
        disabled={busy}
        onClick={() =>
          start(async () => {
            setError(null);
            const result = await createBoard(worldSlug, {
              kind: "canvas",
              name,
              template: "blank",
            });
            if (!result.ok) return setError(result.error);
            router.refresh();
          })
        }
        className="bg-wiki-accent text-wiki-bg rounded-wiki min-h-10 px-4 py-2 font-semibold disabled:opacity-60"
      >
        {es.panels.canvas.create}
      </button>
      {error && <p className="text-wiki-danger text-xs">{error}</p>}
    </>
  );
}
