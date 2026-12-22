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
import type { SheetField, SheetModule } from "@/lib/sheets/variables";
import { AddFieldForm } from "../add-field-form";
import { fieldRenderer, isArranging, type ModuleContext, PublicToggle } from "../sheet-module";
import { useSheetLayout } from "../use-sheet-layout";
import { ActiveEffects, type TempPatch } from "./active-effects";
import { EffectLinesEditor } from "./effect-lines-editor";
import { advanceNotice, restNotice } from "./temp-effects-model";
import { TempEffectForm } from "./temp-effect-form";

/**
 * «Efectos de estado» en el HUD: junta los estados del molde y los temporales con lo que se guarda.
 * Una ficha puede no tener módulo de estados (muchas mini-fichas): quedan los temporales. Un compañero
 * de partida no recibe temporales: ve los estados solo si su módulo es público.
 */
export function ActiveEffectsZone({
  worldSlug,
  sheetId,
  context,
  module = null,
  fields = [],
}: {
  worldSlug: string;
  sheetId: string;
  context: ModuleContext;
  /** El módulo de los estados y sus campos, si la ficha lo tiene. */
  module?: SheetModule | null;
  fields?: SheetField[];
}) {
  const t = es.effects.active;
  const router = useRouter();
  const layout = useSheetLayout(sheetId);
  const [notice, setNotice] = useState<string | null>(null);
  const [openTemp, setOpenTemp] = useState<string | null>(null);
  const [picking, setPicking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [, startTransition] = useTransition();

  // El aviso de lo que terminó dura un momento
  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(null), 8000);
    return () => window.clearTimeout(timer);
  }, [notice]);

  const { effects, canEdit, isGm } = context;
  const temps = effects?.temps ?? [];
  if (!module && (!effects || (!canEdit && temps.length === 0))) return null;

  const foldKey = module ? `module:${module.id}` : "side:effects";
  const arrange = isArranging(context);
  const view = module ? fieldRenderer(module, fields, context, sheetId) : null;
  const show = (field: SheetField) => view?.(field);
  const statuses = fields.filter((field) => field.kind === "status");
  const others = fields.filter((field) => field.kind !== "status");
  // Un texto vacío («Otros efectos») no ocupa lugar: se escribe desde «Agregar»
  const isEmpty = (field: SheetField) =>
    !arrange &&
    field.kind === "text" &&
    !(typeof field.value.text === "string" && field.value.text.trim());
  const filled = others.filter((field) => !isEmpty(field));
  const empty = others.filter(isEmpty);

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
      // El nombre que el GM le puso al módulo, salvo el de fábrica
      title={module && module.label !== t.factoryLabel ? module.label : t.title}
      folded={layout.folded(foldKey)}
      onToggle={() => layout.toggleFold(foldKey)}
      headerActions={module && <PublicToggle module={module} context={context} />}
      // Al acomodar la ficha se ven todos, porque cada uno tiene sus ajustes
      statusesOn={statuses.filter((field) => arrange || field.value.on === true).map(show)}
      statusesOff={statuses.filter((field) => !arrange && field.value.on !== true).map(show)}
      onCount={statuses.filter((field) => field.value.on === true).length}
      notes={filled.length > 0 && <div className="flex flex-col gap-2">{filled.map(show)}</div>}
      moreNotes={empty.length > 0 && <div className="flex flex-col gap-2">{empty.map(show)}</div>}
      manage={
        module &&
        arrange && (
          <AddFieldForm
            moduleLabel={module.label}
            onAdd={(label, kind, display) => context.onAdd(module.id, label, kind, display)}
          />
        )
      }
      temps={temps}
      canEdit={canEdit}
      canTemps={canEdit && effects !== null}
      openTemp={openTemp}
      onOpenTemp={setOpenTemp}
      picking={picking}
      onPick={setPicking}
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
      lineEditor={(temp) =>
        effects && (
          <details className="text-xs">
            <summary className="text-wiki-muted cursor-pointer pointer-coarse:py-3">
              {t.lines}
            </summary>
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
        )
      }
      addForm={
        effects && (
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
        )
      }
    />
  );
}
