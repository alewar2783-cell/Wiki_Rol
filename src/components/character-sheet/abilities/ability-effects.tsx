"use client";

import { useRouter } from "@/components/panels/panel-context";
import { useState } from "react";
import { es } from "@/i18n/es";
import type { AbilityUseKind, AbilityUseMode, SheetAbility } from "@/lib/sheets/abilities";
import type { EffectTarget } from "@/lib/sheets/effects";
import type { EffectRecipe } from "@/lib/sheets/effects-recipe";
import { setEffectLines } from "@/server/actions/effects";
import { EffectLinesEditor } from "../effects/effect-lines-editor";
import { visibleLines } from "../effects/effect-lines-model";
import { NumberBox, TextBox } from "../sheet-field";
import type { AbilityChange } from "./ability-panel";

// Los efectos de una habilidad: el interruptor de las pasivas, los renglones que cuentan mientras está
// activa y el efecto temporal que crea al usarla (nombre, duración, modo y renglones).

const select = "border-wiki-border bg-wiki-bg rounded-wiki min-w-0 border px-1.5 py-0.5 text-sm";
const heading = "text-wiki-muted text-xs font-semibold tracking-wide uppercase";
const MODES: AbilityUseMode[] = ["renew", "stack", "accumulate"];

/** Lo que este panel necesita de una habilidad: la del catálogo no tiene interruptor de activa. */
export type EffectsAbility = Pick<
  SheetAbility,
  "id" | "passiveLines" | "useLines" | "useName" | "useKind" | "useRounds" | "useMode"
> & { isActive?: boolean };

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-2 text-sm">
      <span className="text-wiki-muted">{label}</span>
      <span className="flex min-w-0 items-center justify-end gap-1">{children}</span>
    </div>
  );
}

export function AbilityEffects({
  worldSlug,
  ability,
  targets,
  recipe,
  canEdit,
  isGm,
  change,
  catalog = false,
}: {
  worldSlug: string;
  ability: EffectsAbility;
  targets: readonly EffectTarget[];
  recipe: EffectRecipe;
  canEdit: boolean;
  isGm: boolean;
  change: (patch: AbilityChange) => void;
  /** Es una habilidad del catálogo del mundo: sin interruptor, y sus renglones son del catálogo. */
  catalog?: boolean;
}) {
  const t = es.abilities.effects;
  const router = useRouter();
  const [bad, setBad] = useState(false);
  const save =
    (part: "passive" | "use") => async (lines: Parameters<typeof setEffectLines>[0]["lines"]) => {
      const outcome = await setEffectLines({
        worldSlug,
        sourceKind: `${catalog ? "catalog_ability" : "ability"}_${part}` as const,
        sourceId: ability.id,
        lines,
      });
      if (outcome.ok) router.refresh();
      return outcome;
    };
  const showPassive = canEdit || visibleLines(ability.passiveLines).length > 0;
  const showOnUse = canEdit || ability.useKind !== null;
  if (!showPassive && !showOnUse && !canEdit) return null;

  const chooseKind = (kind: AbilityUseKind | null) =>
    change({
      useKind: kind,
      useRounds: kind === "rounds" ? (ability.useRounds ?? 1) : null,
    });

  return (
    <div className="flex flex-col gap-3">
      {!catalog && (
        <label className="flex items-center gap-1 text-sm">
          <input
            type="checkbox"
            disabled={!canEdit}
            checked={ability.isActive ?? true}
            onChange={(event) => change({ isActive: event.target.checked })}
          />
          {t.active}
        </label>
      )}

      {showPassive && (
        <section aria-label={t.passiveTitle} className="flex flex-col gap-1">
          <h3 className={heading}>{t.passiveTitle}</h3>
          <EffectLinesEditor
            lines={ability.passiveLines}
            targets={targets}
            recipe={recipe}
            canHide={isGm}
            readOnly={!canEdit}
            onSave={save("passive")}
          />
        </section>
      )}

      {showOnUse && (
        <section aria-label={t.onUseTitle} className="flex flex-col gap-1">
          <h3 className={heading}>{t.onUseTitle}</h3>
          {canEdit ? (
            <>
              <Row label={t.useName}>
                <TextBox
                  label={t.useName}
                  value={ability.useName ?? ""}
                  disabled={false}
                  multiline={false}
                  onCommit={(value) =>
                    change({ useName: value.trim() === "" ? null : value.trim() })
                  }
                />
              </Row>
              <Row label={t.duration}>
                <select
                  aria-label={t.duration}
                  value={ability.useKind ?? "none"}
                  onChange={(event) =>
                    chooseKind(
                      event.target.value === "none" ? null : (event.target.value as AbilityUseKind),
                    )
                  }
                  className={select}
                >
                  <option value="none">{t.durationOptions.none}</option>
                  <option value="rounds">{t.durationOptions.rounds}</option>
                  <option value="rest">{t.durationOptions.rest}</option>
                </select>
              </Row>
              {ability.useKind === "rounds" && (
                <Row label={t.rounds}>
                  <NumberBox
                    label={t.rounds}
                    value={ability.useRounds}
                    disabled={false}
                    min={0}
                    onCommit={(value) => {
                      setBad(false);
                      if (value !== null) change({ useRounds: value });
                    }}
                    onInvalid={() => setBad(true)}
                  />
                </Row>
              )}
              {ability.useKind !== null && (
                <>
                  <Row label={t.mode}>
                    <select
                      aria-label={t.mode}
                      value={ability.useMode}
                      onChange={(event) =>
                        change({ useMode: event.target.value as AbilityUseMode })
                      }
                      className={select}
                    >
                      {MODES.map((mode) => (
                        <option key={mode} value={mode}>
                          {t.modes[mode].label}
                        </option>
                      ))}
                    </select>
                  </Row>
                  <p className="text-wiki-muted text-xs">{t.modes[ability.useMode].hint}</p>
                  <EffectLinesEditor
                    lines={ability.useLines}
                    targets={targets}
                    recipe={recipe}
                    canHide={isGm}
                    readOnly={false}
                    onSave={save("use")}
                  />
                </>
              )}
              {ability.useKind === null && <p className="text-wiki-muted text-xs">{t.noOnUse}</p>}
            </>
          ) : (
            <EffectLinesEditor
              lines={ability.useLines}
              targets={targets}
              recipe={recipe}
              canHide={false}
              readOnly
              onSave={save("use")}
            />
          )}
        </section>
      )}
      {bad && (
        <p role="alert" className="text-wiki-danger text-xs">
          {es.sheets.errors.invalid}
        </p>
      )}
    </div>
  );
}
