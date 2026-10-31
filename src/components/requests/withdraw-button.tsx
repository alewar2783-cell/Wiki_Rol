"use client";

import { useState, useTransition } from "react";
import { es } from "@/i18n/es";
import { withdrawKnowledgeRequest } from "@/server/actions/requests";

/** Retirar una solicitud pendiente (F6.3). */
export function WithdrawButton({ worldSlug, requestId }: { worldSlug: string; requestId: string }) {
  const [error, setError] = useState<string | null>(null);
  const [busy, startBusy] = useTransition();
  return (
    <span className="flex items-center gap-2">
      <button
        type="button"
        disabled={busy}
        onClick={() =>
          startBusy(async () => {
            setError(null);
            const outcome = await withdrawKnowledgeRequest({ worldSlug, requestId });
            if (!outcome.ok) setError(outcome.error);
          })
        }
        className="text-wiki-muted hover:text-wiki-danger text-xs underline disabled:opacity-50"
      >
        {busy ? es.requests.withdrawing : es.requests.withdraw}
      </button>
      {error && (
        <span role="alert" className="text-wiki-danger text-xs">
          {error}
        </span>
      )}
    </span>
  );
}
