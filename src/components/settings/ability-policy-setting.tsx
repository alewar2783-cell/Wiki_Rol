"use client";

import { useRouter } from "@/components/panels/panel-context";
import { useState, useTransition } from "react";
import { es } from "@/i18n/es";
import { setAbilityUsePolicy } from "@/server/actions/abilities";

// «Si no alcanza el costo»: avisar y dejar usar (si la barra puede quedar en negativo) o bloquear siempre.
export function AbilityPolicySetting({
  worldSlug,
  value,
}: {
  worldSlug: string;
  value: "warn" | "block";
}) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [busy, startTransition] = useTransition();
  const t = es.abilities.policy;
  return (
    <div className="flex flex-col gap-1 text-sm">
      <label className="flex flex-col gap-0.5">
        {t.label}
        <select
          aria-label={t.label}
          value={value}
          disabled={busy}
          onChange={(event) => {
            const policy = event.target.value === "block" ? "block" : "warn";
            setError(null);
            startTransition(async () => {
              const outcome = await setAbilityUsePolicy({ worldSlug, policy });
              if (outcome.ok) router.refresh();
              else setError(outcome.error);
            });
          }}
          className="border-wiki-border bg-wiki-bg rounded-wiki max-w-md border px-1.5 py-0.5"
        >
          <option value="warn">{t.warn}</option>
          <option value="block">{t.block}</option>
        </select>
      </label>
      <p className="text-wiki-muted text-xs">{t.hint}</p>
      {error && (
        <p role="alert" className="text-wiki-danger text-xs">
          {error}
        </p>
      )}
    </div>
  );
}
