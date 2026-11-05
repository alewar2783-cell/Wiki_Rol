"use client";

import { Minus, Plus } from "lucide-react";
import { useState } from "react";
import { es } from "@/i18n/es";
import type { CostContext, SheetAbility } from "@/lib/sheets/abilities";
import { NumberBox } from "../sheet-field";
import { CostsEditor } from "./costs-editor";
import type { AbilityChange } from "./ability-panel";

// Lo que cuesta usar una habilidad y cómo se recupera: costos, usos propios y a quién avisa.

const select = "border-wiki-border bg-wiki-bg rounded-wiki min-w-0 border px-1.5 py-0.5 text-sm";
const iconButton = "text-wiki-muted hover:text-wiki-text hover:bg-wiki-hover rounded-wiki p-0.5";

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-2 text-sm">
      <span className="text-wiki-muted">{label}</span>
      <span className="flex min-w-0 items-center justify-end gap-1">{children}</span>
    </div>
  );
}

export function AbilityRules({
  ability,
  costContext,
  canEdit,
  change,
}: {
  ability: SheetAbility;
  costContext: CostContext;
  canEdit: boolean;
  change: (patch: AbilityChange) => void;
}) {
  const t = es.abilities;
  const [bad, setBad] = useState(false);
  const withUses = ability.usesMax !== null && ability.usesCurrent !== null;
  const setUses = (value: number) =>
    change({ usesCurrent: Math.min(Math.max(value, 0), ability.usesMax ?? 0) });

  if (!canEdit) return null;
  return (
    <div className="flex flex-col gap-3">
      <section aria-label={t.costsEditor.title} className="flex flex-col gap-1">
        <h3 className="text-wiki-muted text-xs font-semibold tracking-wide uppercase">
          {t.costsEditor.title}
        </h3>
        <CostsEditor
          costs={ability.costs}
          context={costContext}
          onChange={(costs) => {
            setBad(false);
            change({ costs });
          }}
          onInvalid={() => setBad(true)}
        />
      </section>
      <section aria-label={t.rules.usesTitle} className="flex flex-col gap-1">
        <h3 className="text-wiki-muted text-xs font-semibold tracking-wide uppercase">
          {t.rules.usesTitle}
        </h3>
        <Row label={t.rules.usesMax}>
          <NumberBox
            label={t.rules.usesMax}
            value={ability.usesMax}
            disabled={false}
            min={1}
            onCommit={(value) => {
              setBad(false);
              change({ usesMax: value });
            }}
            onInvalid={() => setBad(true)}
          />
        </Row>
        {withUses && (
          <>
            <Row label={t.rules.usesLeft}>
              <button
                type="button"
                aria-label={t.rules.decrease}
                onClick={() => setUses((ability.usesCurrent ?? 0) - 1)}
                className={iconButton}
              >
                <Minus size={14} aria-hidden />
              </button>
              <span className="tabular-nums">
                {ability.usesCurrent}/{ability.usesMax}
              </span>
              <button
                type="button"
                aria-label={t.rules.increase}
                onClick={() => setUses((ability.usesCurrent ?? 0) + 1)}
                className={iconButton}
              >
                <Plus size={14} aria-hidden />
              </button>
            </Row>
            <Row label={t.rules.recovery}>
              <select
                aria-label={t.rules.recovery}
                value={ability.recovery}
                onChange={(event) =>
                  change({ recovery: event.target.value as SheetAbility["recovery"] })
                }
                className={select}
              >
                {(["rest", "round", "manual"] as const).map((way) => (
                  <option key={way} value={way}>
                    {t.rules.recoveryOptions[way]}
                  </option>
                ))}
              </select>
            </Row>
          </>
        )}
        {!withUses && <p className="text-wiki-muted text-xs">{t.rules.noUses}</p>}
      </section>
      <Row label={t.rules.notify}>
        <select
          aria-label={t.rules.notify}
          value={ability.notify}
          onChange={(event) => change({ notify: event.target.value as SheetAbility["notify"] })}
          className={select}
        >
          {(["all", "gm"] as const).map((who) => (
            <option key={who} value={who}>
              {t.rules.notifyOptions[who]}
            </option>
          ))}
        </select>
      </Row>
      {bad && (
        <p role="alert" className="text-wiki-danger text-xs">
          {es.sheets.errors.invalid}
        </p>
      )}
    </div>
  );
}
