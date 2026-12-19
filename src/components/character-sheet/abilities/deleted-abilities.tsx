"use client";

import { useRouter } from "@/components/panels/panel-context";
import { useState, useTransition } from "react";
import { es } from "@/i18n/es";
import type { SheetAbility } from "@/lib/sheets/abilities";
import { restoreAbility } from "@/server/actions/abilities";

/** Lo borrado se puede recuperar. */
export function DeletedAbilities({
  worldSlug,
  abilities,
  canEdit,
}: {
  worldSlug: string;
  abilities: SheetAbility[];
  canEdit: boolean;
}) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [busy, startTransition] = useTransition();
  if (abilities.length === 0) return null;
  return (
    <details className="text-sm">
      <summary className="text-wiki-muted cursor-pointer text-xs font-semibold tracking-wide uppercase">
        {es.abilities.deleted}
      </summary>
      <ul className="mt-1 flex flex-col gap-1">
        {abilities.map((ability) => (
          <li key={ability.id} className="flex items-center justify-between gap-2">
            <span className="min-w-0 truncate">{ability.name}</span>
            {canEdit && (
              <button
                type="button"
                disabled={busy}
                aria-label={es.abilities.restoreAbility(ability.name)}
                onClick={() => {
                  setError(null);
                  startTransition(async () => {
                    const outcome = await restoreAbility({ worldSlug, id: ability.id });
                    if (outcome.ok) router.refresh();
                    else setError(outcome.error);
                  });
                }}
                className="text-wiki-link hover:underline disabled:opacity-50"
              >
                {es.abilities.restore}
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
