"use client";

import { useRouter } from "@/components/panels/panel-context";
import { useState, useTransition } from "react";
import { es } from "@/i18n/es";
import type { SheetItem } from "@/lib/sheets/inventory";
import { restoreSheetItem } from "@/server/actions/inventory";

/** Lo borrado se puede recuperar. Vuelve desequipado, para no pasar un límite. */
export function DeletedItems({
  worldSlug,
  items,
  canEdit,
}: {
  worldSlug: string;
  items: SheetItem[];
  canEdit: boolean;
}) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [busy, startTransition] = useTransition();
  if (items.length === 0) return null;
  return (
    <details className="text-sm">
      <summary className="text-wiki-muted cursor-pointer text-xs font-semibold tracking-wide uppercase">
        {es.inventory.deleted}
      </summary>
      <ul className="mt-1 flex flex-col gap-1">
        {items.map((item) => (
          <li key={item.id} className="flex items-center justify-between gap-2">
            <span className="min-w-0 truncate">{item.name}</span>
            {canEdit && (
              <button
                type="button"
                disabled={busy}
                aria-label={es.inventory.restoreItem(item.name)}
                onClick={() => {
                  setError(null);
                  startTransition(async () => {
                    const outcome = await restoreSheetItem({ worldSlug, itemId: item.id });
                    if (outcome.ok) router.refresh();
                    else setError(outcome.error);
                  });
                }}
                className="text-wiki-link hover:underline disabled:opacity-50"
              >
                {es.inventory.restore}
              </button>
            )}
          </li>
        ))}
      </ul>
      {error && (
        <p role="alert" className="text-wiki-danger text-xs">
          {error}
        </p>
      )}
    </details>
  );
}
