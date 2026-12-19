"use client";

import { useRouter } from "@/components/panels/panel-context";
import { useState, useTransition } from "react";
import { es } from "@/i18n/es";
import {
  type CombatStatKey,
  type CombatStatMap,
  ROLLEANDOU_DEFAULT_MAP,
} from "@/lib/combat/stat-map";
import { setCombatSettings } from "@/server/actions/combat";

const KEYS: CombatStatKey[] = ["v", "precision", "f", "dmg", "dmgD", "dmgM", "hp", "mana"];

// Ajustes → Combate: el sistema del mundo y, con uno elegido, qué campo de la ficha es cada stat.
export function CombatSettings({
  worldSlug,
  system,
  statMap,
}: {
  worldSlug: string;
  system: "none" | "rolleandou";
  statMap: CombatStatMap;
}) {
  const router = useRouter();
  const t = es.combat.settings;
  const [draftSystem, setDraftSystem] = useState(system);
  const [draftMap, setDraftMap] = useState<CombatStatMap>(statMap);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [busy, startTransition] = useTransition();

  const save = () => {
    setError(null);
    setDone(false);
    startTransition(async () => {
      const outcome = await setCombatSettings({
        worldSlug,
        system: draftSystem,
        statMap: draftMap,
      });
      if (outcome.ok) {
        setDone(true);
        router.refresh();
      } else setError(outcome.error);
    });
  };

  return (
    <div className="flex flex-col gap-2 text-sm">
      <label className="flex flex-col gap-0.5">
        {t.systemLabel}
        <select
          aria-label={t.systemLabel}
          value={draftSystem}
          disabled={busy}
          onChange={(event) =>
            setDraftSystem(event.target.value === "rolleandou" ? "rolleandou" : "none")
          }
          className="border-wiki-border bg-wiki-bg rounded-wiki max-w-md border px-1.5 py-0.5"
        >
          <option value="none">{t.none}</option>
          <option value="rolleandou">{t.rolleandou}</option>
        </select>
      </label>
      <p className="text-wiki-muted text-xs">{t.hint}</p>
      {draftSystem === "rolleandou" && <p className="text-wiki-muted text-xs">{t.statsHint}</p>}
      {draftSystem === "rolleandou" && <p className="text-wiki-muted text-xs">{t.emptyHint}</p>}
      {draftSystem === "rolleandou" && (
        <div className="grid max-w-md grid-cols-2 gap-2">
          {KEYS.map((key) => (
            <label key={key} className="flex flex-col gap-0.5">
              {t.fields[key]}
              <input
                aria-label={t.fields[key]}
                value={draftMap[key]}
                placeholder={ROLLEANDOU_DEFAULT_MAP[key]}
                disabled={busy}
                maxLength={40}
                onChange={(event) => setDraftMap({ ...draftMap, [key]: event.target.value })}
                className="border-wiki-border bg-wiki-bg rounded-wiki border px-1.5 py-0.5"
              />
            </label>
          ))}
        </div>
      )}
      <div className="flex items-center gap-3">
        <button
          type="button"
          disabled={busy}
          onClick={save}
          className="border-wiki-border rounded-wiki border px-3 py-1 hover:underline"
        >
          {t.save}
        </button>
        {done && <span className="text-wiki-muted text-xs">{t.saved}</span>}
      </div>
      {error && (
        <p role="alert" className="text-wiki-danger text-xs">
          {error}
        </p>
      )}
    </div>
  );
}
