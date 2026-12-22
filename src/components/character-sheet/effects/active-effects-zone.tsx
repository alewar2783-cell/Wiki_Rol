"use client";

import { useRouter } from "@/components/panels/panel-context";
import { useEffect, useState, useTransition } from "react";
import { es } from "@/i18n/es";
import {
  addTempEffect,
  advanceRound,
  type EffectOutcome,
  removeTempEffect,
  restSheet,
  updateTempEffect,
} from "@/server/actions/effects";
import type { ModuleContext } from "../sheet-module";
import { useSheetLayout } from "../use-sheet-layout";
import { ActiveEffects, type TempPatch } from "./active-effects";
import { EffectLinesEditor } from "./effect-lines-editor";
import { advanceNotice, restNotice } from "./temp-effects-model";
import { TempEffectForm } from "./temp-effect-form";

/**
 * «Efectos activos» en el HUD: junta lo que se ve (los temporales de la ficha) con lo que se guarda.
 * Un compañero de partida no recibe temporales: para él la zona no existe.
 */
export function ActiveEffectsZone({
  worldSlug,
  sheetId,
  context,
}: {
  worldSlug: string;
  sheetId: string;
  context: ModuleContext;
}) {
  const t = es.effects.active;
  const router = useRouter();
  const layout = useSheetLayout(sheetId);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [, startTransition] = useTransition();

  // El aviso de lo que terminó dura un momento
  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(null), 8000);
    return () => window.clearTimeout(timer);
  }, [notice]);

  const { effects, canEdit, isGm } = context;
  if (!effects || (!canEdit && effects.temps.length === 0)) return null;

  const run = <Extra extends object>(
    task: () => Promise<EffectOutcome<Extra>>,
    then?: (outcome: { ok: true } & Extra) => void,
  ) => {
    setError(null);
    setNotice(null);
    startTransition(async () => {
      const outcome = await task();
      if (!outcome.ok) {
        setError(outcome.error);
        return;
      }
      then?.(outcome);
      router.refresh();
    });
  };

  return (
    <ActiveEffects
      folded={layout.folded("side:effects")}
      onToggle={() => layout.toggleFold("side:effects")}
      temps={effects.temps}
      canEdit={canEdit}
      notice={notice}
      error={error}
      onAdvance={() =>
        run(
          () => advanceRound({ worldSlug, sheetId }),
          ({ expired, recovered, minisEnded }) =>
            setNotice(advanceNotice(expired, recovered, minisEnded)),
        )
      }
      onRest={() =>
        run(
          () => restSheet({ worldSlug, sheetId }),
          ({ ended, recovered, minisEnded }) => setNotice(restNotice(ended, recovered, minisEnded)),
        )
      }
      onUpdate={(id: string, patch: TempPatch) =>
        run(() => updateTempEffect({ worldSlug, id, patch }))
      }
      onRemove={(id) => run(() => removeTempEffect({ worldSlug, id }))}
      onInvalid={() => setError(t.form.invalidRounds)}
      lineEditor={(temp) => (
        <details className="text-xs">
          <summary className="text-wiki-muted cursor-pointer">{t.lines}</summary>
          <div className="pt-1">
            <EffectLinesEditor
              lines={context.linesOf("temp", temp.id)}
              targets={context.targets}
              recipe={effects.recipe}
              canHide={isGm}
              readOnly={false}
              onSave={(lines) => context.onSaveEffects("temp", temp.id, lines)}
            />
          </div>
        </details>
      )}
      addForm={
        <TempEffectForm
          targets={context.targets}
          recipe={effects.recipe}
          isGm={isGm}
          onAdd={async (input) => {
            const outcome = await addTempEffect({ worldSlug, sheetId, ...input });
            if (outcome.ok) router.refresh();
            return outcome;
          }}
        />
      }
    />
  );
}
