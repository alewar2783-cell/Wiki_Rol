"use client";

import { useRouter } from "@/components/panels/panel-context";
import { useState, useTransition } from "react";
import { es } from "@/i18n/es";
import type { IncomingItem, OutgoingItem } from "@/lib/sheets/inventory";
import { acceptSheetItem, cancelSheetItem, rejectSheetItem } from "@/server/actions/inventory";
import type { SheetOutcome } from "@/server/actions/sheets";

// Las entregas pendientes: lo que llega se acepta o se rechaza, y lo enviado se puede cancelar.
// Si la entrega ya no está (el otro se adelantó), se avisa y la lista se actualiza.

export function Transfers({
  worldSlug,
  incoming,
  outgoing,
  canEdit,
}: {
  worldSlug: string;
  incoming: IncomingItem[];
  outgoing: OutgoingItem[];
  canEdit: boolean;
}) {
  const t = es.inventory.give;
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [busy, startTransition] = useTransition();
  if (incoming.length === 0 && outgoing.length === 0) return null;

  const run = (task: () => Promise<SheetOutcome>) => {
    setError(null);
    startTransition(async () => {
      const outcome = await task();
      if (!outcome.ok) setError(outcome.error);
      router.refresh();
    });
  };
  const action = (label: string, name: string, onClick: () => void, danger = false) => (
    <button
      type="button"
      disabled={busy}
      aria-label={`${label}: ${name}`}
      onClick={onClick}
      className={`text-sm hover:underline disabled:opacity-50 ${
        danger ? "text-wiki-danger" : "text-wiki-link"
      }`}
    >
      {label}
    </button>
  );

  return (
    <section
      aria-label={t.pending}
      className="border-wiki-border rounded-wiki flex flex-col gap-1 border p-2"
    >
      <h3 className="text-wiki-muted text-xs font-semibold tracking-wide uppercase">{t.pending}</h3>
      <ul className="flex flex-col gap-1 text-sm">
        {incoming.map((item) => (
          <li key={item.id} className="flex flex-wrap items-center justify-between gap-2">
            <span className="min-w-0">
              {t.incoming(item.fromCharacter, item.quantity, item.name)}
            </span>
            {canEdit && (
              <span className="flex gap-3">
                {action(t.accept, item.name, () =>
                  run(() => acceptSheetItem({ worldSlug, itemId: item.id })),
                )}
                {action(
                  t.reject,
                  item.name,
                  () => run(() => rejectSheetItem({ worldSlug, itemId: item.id })),
                  true,
                )}
              </span>
            )}
          </li>
        ))}
        {outgoing.map((item) => (
          <li key={item.id} className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-wiki-muted min-w-0">
              {t.outgoing(item.toCharacter, item.quantity, item.name)}
            </span>
            {canEdit &&
              action(t.cancel, item.name, () =>
                run(() => cancelSheetItem({ worldSlug, itemId: item.id })),
              )}
          </li>
        ))}
      </ul>
      {error && (
        <p role="alert" className="text-wiki-danger text-xs">
          {error}
        </p>
      )}
    </section>
  );
}
