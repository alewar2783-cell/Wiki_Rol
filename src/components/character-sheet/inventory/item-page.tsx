"use client";

import { useRouter } from "@/components/panels/panel-context";
import { type ReactNode, useState, useTransition } from "react";
import { es } from "@/i18n/es";
type EnsureOutcome = { ok: true } | { ok: false; error: string };

/**
 * La página de bloques de un objeto. Casi ninguno la necesita, así que se crea recién cuando alguien
 * toca para escribir. Sin `ensure`, quien mira no puede crearla y no se dibuja nada.
 */
export function ItemPage({
  pageId,
  ensure,
  children,
}: {
  pageId: string | null;
  ensure: (() => Promise<EnsureOutcome>) | null;
  children: ReactNode;
}) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [busy, startTransition] = useTransition();
  if (pageId) return <div data-item-page={pageId}>{children}</div>;
  if (!ensure) return null;
  return (
    <div className="flex flex-col gap-1">
      <button
        type="button"
        disabled={busy}
        onClick={() => {
          setError(null);
          startTransition(async () => {
            const outcome = await ensure();
            if (outcome.ok) router.refresh();
            else setError(outcome.error);
          });
        }}
        className="border-wiki-border text-wiki-muted hover:bg-wiki-hover rounded-wiki min-h-24 w-full border border-dashed p-2 text-left text-sm"
      >
        {es.inventory.form.writeHere}
      </button>
      {error && (
        <p role="alert" className="text-wiki-danger text-xs">
          {error}
        </p>
      )}
    </div>
  );
}
