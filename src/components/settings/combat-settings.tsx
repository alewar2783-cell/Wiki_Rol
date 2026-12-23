"use client";

import { useRouter } from "@/components/panels/panel-context";
import { useState, useTransition } from "react";
import { SwordIcon } from "@/components/icons/sword";
import { esCombat } from "@/i18n/combat";
import {
  type CombatStatKey,
  type CombatStatMap,
  ROLLEANDOU_DEFAULT_MAP,
} from "@/lib/combat/stat-map";
import { setCombatSettings } from "@/server/actions/combat";
import { Row, settingsInput, settingsRow, settingsSelect } from "./parts";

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
  const t = esCombat.settings;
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
      <Row icon={SwordIcon} title={t.systemLabel} hint={t.hint}>
        <select
          aria-label={t.systemLabel}
          value={draftSystem}
          disabled={busy}
          onChange={(event) =>
            setDraftSystem(event.target.value === "rolleandou" ? "rolleandou" : "none")
          }
          className={`${settingsSelect} w-36`}
        >
          <option value="none">{t.none}</option>
          <option value="rolleandou">{t.rolleandou}</option>
        </select>
        <button type="button" disabled={busy} onClick={save} className="btn btn-sm">
          {t.save}
        </button>
        {done && (
          <span role="status" className="text-wiki-muted text-xs">
            {t.saved}
          </span>
        )}
      </Row>
      {draftSystem === "rolleandou" && (
        <details className={`${settingsRow} px-3.5 py-2`}>
          <summary className="min-h-7 cursor-pointer text-[13px] font-semibold">
            {t.statsTitle}
          </summary>
          <div className="flex flex-col gap-2 pt-2">
            <p className="text-wiki-muted text-[12.5px]">
              {t.statsHint} {t.emptyHint}
            </p>
            <div className="grid grid-cols-2 gap-2 pane-sm:grid-cols-4">
              {KEYS.map((key) => (
                <label
                  key={key}
                  className="text-wiki-soft flex min-w-0 flex-col gap-1 text-[12.5px] font-semibold"
                >
                  {t.fields[key]}
                  <input
                    aria-label={t.fields[key]}
                    value={draftMap[key]}
                    placeholder={ROLLEANDOU_DEFAULT_MAP[key]}
                    disabled={busy}
                    maxLength={40}
                    onChange={(event) => setDraftMap({ ...draftMap, [key]: event.target.value })}
                    className={`${settingsInput} text-wiki-text font-normal`}
                  />
                </label>
              ))}
            </div>
          </div>
        </details>
      )}
      {error && (
        <p role="alert" className="text-wiki-danger text-xs">
          {error}
        </p>
      )}
    </div>
  );
}
