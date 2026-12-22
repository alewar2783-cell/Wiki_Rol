"use client";

import { useRouter } from "@/components/panels/panel-context";
import { useState, useTransition } from "react";
import { LightningIcon } from "@/components/icons/lightning";
import { es } from "@/i18n/es";
import { setAbilityUsePolicy } from "@/server/actions/abilities";
import { Row } from "./parts";

const t = es.abilities.policy;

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
  const choose = (policy: "warn" | "block") => {
    if (policy === value) return;
    setError(null);
    startTransition(async () => {
      const outcome = await setAbilityUsePolicy({ worldSlug, policy });
      if (outcome.ok) router.refresh();
      else setError(outcome.error);
    });
  };
  return (
    <div className="flex flex-col gap-1">
      <Row icon={LightningIcon} title={t.label} hint={`${t[value]}. ${t.hint}`}>
        <span
          role="group"
          aria-label={t.label}
          className="border-wiki-glass-line rounded-wiki inline-flex gap-0.5 border bg-[color-mix(in_srgb,var(--wiki-bg)_45%,transparent)] p-[3px]"
        >
          {(["warn", "block"] as const).map((policy) => (
            <button
              key={policy}
              type="button"
              aria-pressed={policy === value}
              disabled={busy}
              title={t[policy]}
              onClick={() => choose(policy)}
              className="text-wiki-muted hover:text-wiki-text aria-pressed:bg-wiki-selected aria-pressed:text-wiki-text h-[1.625rem] rounded-[calc(var(--wiki-radius)-3px)] px-2.5 text-[12.5px] font-bold"
            >
              {policy === "warn" ? t.warnShort : t.blockShort}
            </button>
          ))}
        </span>
      </Row>
      {error && (
        <p role="alert" className="text-wiki-danger text-xs">
          {error}
        </p>
      )}
    </div>
  );
}
