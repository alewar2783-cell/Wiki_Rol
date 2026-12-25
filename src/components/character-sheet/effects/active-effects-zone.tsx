"use client";

import { useRouter } from "@/components/panels/panel-context";
import { useState, useTransition } from "react";
import { es } from "@/i18n/es";
import {
  addTempEffect,
  type EffectOutcome,
  removeTempEffect,
  updateTempEffect,
} from "@/server/actions/effects";
import { fieldDisplay, type SheetField, type SheetModule } from "@/lib/sheets/variables";
import { AddFieldForm } from "../add-field-form";
import { fieldRenderer, isArranging, type ModuleContext, PublicToggle } from "../sheet-module";
import { SortHandle } from "../sortable";
import { useSheetLayout } from "../use-sheet-layout";
import { ActiveEffects, effectChip, LevelChip, type TempPatch } from "./active-effects";
import { EffectLinesEditor } from "./effect-lines-editor";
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
  const [openTemp, setOpenTemp] = useState<string | null>(null);
  const [picking, setPicking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [, startTransition] = useTransition();

  const { effects, canEdit, isGm } = context;
  const temps = effects?.temps ?? [];
  if (!module && (!effects || (!canEdit && temps.length === 0))) return null;

  const foldKey = module ? `module:${module.id}` : "side:effects";
  const arrange = isArranging(context);
  const view = module ? fieldRenderer(module, fields, context, sheetId) : null;
  const show = (field: SheetField) => view?.(field);
  const statuses = fields.filter((field) => field.kind === "status");
  // Un número (Cansancio) también es un efecto: en 0 no está puesto, y desde 1 es una pastilla con su nivel
  const levels = arrange
    ? []
    : fields.filter(
        (field) => field.kind === "number" && !field.formula && !context.breakdowns[field.key],
      );
  const levelOf = (field: SheetField) => {
    const display = fieldDisplay(field, context.variables);
    return display.kind === "value" ? (display.number ?? 0) : 0;
  };
  const levelsOn = levels.filter((field) => levelOf(field) !== 0);
  const levelsOff = levels.filter((field) => levelOf(field) === 0);
  const setLevel = (field: SheetField, number: number) =>
    context.actions.onChange(field.id, { number });
  const others = fields.filter((field) => field.kind !== "status" && !levels.includes(field));
  // Un texto vacío («Otros efectos») no ocupa lugar: se escribe desde «Agregar»
  const isEmpty = (field: SheetField) =>
    !arrange &&
    field.kind === "text" &&
    !(typeof field.value.text === "string" && field.value.text.trim());
  const filled = others.filter((field) => !isEmpty(field));
  const empty = others.filter(isEmpty);

  const run = (task: () => Promise<EffectOutcome>) => {
    setError(null);
    startTransition(async () => {
      const outcome = await task();
      if (!outcome.ok) {
        setError(outcome.error);
        return;
      }
      router.refresh();
    });
  };

  return (
    <ActiveEffects
      // El nombre que el GM le puso al módulo, salvo el de fábrica
      title={module && module.label !== t.factoryLabel ? module.label : t.title}
      folded={layout.folded(foldKey)}
      onToggle={() => layout.toggleFold(foldKey)}
      headerActions={
        module && (
          <>
            <SortHandle kind="module" id={module.id} label={module.label} />
            <PublicToggle module={module} context={context} />
          </>
        )
      }
      // Al acomodar la ficha se ven todos, porque cada uno tiene sus ajustes
      statusesOn={[
        ...statuses.filter((field) => arrange || field.value.on === true).map(show),
        ...levelsOn.map((field) => (
          <LevelChip
            key={field.id}
            label={field.label}
            level={levelOf(field)}
            onChange={canEdit ? (level) => setLevel(field, level) : null}
            onInvalid={() => context.actions.onError(field.id, es.sheets.errors.invalid)}
          />
        )),
      ]}
      statusesOff={[
        ...statuses.filter((field) => !arrange && field.value.on !== true).map(show),
        ...levelsOff.map((field) => (
          <button
            key={field.id}
            type="button"
            onClick={() => setLevel(field, 1)}
            className={`${effectChip} border-wiki-glass-line bg-wiki-control text-wiki-muted hover:text-wiki-text`}
          >
            {field.label}
          </button>
        )),
      ]}
      onCount={statuses.filter((field) => field.value.on === true).length + levelsOn.length}
      notes={filled.length > 0 && <div className="flex flex-col gap-2">{filled.map(show)}</div>}
      moreNotes={empty.length > 0 && <div className="flex flex-col gap-2">{empty.map(show)}</div>}
      manage={
        module &&
        arrange && (
          <AddFieldForm
            moduleLabel={module.label}
            onAdd={(...added) => context.onAdd(module.id, ...added)}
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
      error={error}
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
