"use client";

import { useMemo } from "react";
import { es } from "@/i18n/es";
import { type StatusEffect, statusEffectSchema } from "@/lib/sheets/definition";
import type { EffectTarget } from "@/lib/sheets/effects";
import type { EffectRecipe } from "@/lib/sheets/effects-recipe";
import type { EffectOutcome } from "@/server/actions/effects";
import { EffectLinesEditor } from "./effect-lines-editor";
import type { EditableLine, EffectLineInput } from "./effect-lines-model";

/** Los efectos del molde como renglones del editor (sin id propio: el número de orden hace de id). */
function asLines(effects: readonly StatusEffect[]): EditableLine[] {
  return effects.map((effect, index) => ({
    id: String(index),
    target: effect.target,
    step: effect.step,
    value: effect.value,
    hidden: false,
  }));
}

/** Los efectos que el molde le puso a un estado (lo que no cumple la forma se ignora). */
export function templateEffectsOf(config: unknown): StatusEffect[] {
  const list = (config as { effects?: unknown } | undefined)?.effects;
  const parsed = statusEffectSchema.array().safeParse(list);
  return parsed.success ? parsed.data : [];
}

/** En el editor del molde: los efectos de un estado, que se guardan en `config.effects`. */
export function TemplateStatusEffects({
  effects,
  targets,
  recipe,
  onChange,
}: {
  effects: readonly StatusEffect[];
  targets: readonly EffectTarget[];
  recipe: EffectRecipe;
  onChange: (effects: StatusEffect[]) => void;
}) {
  const t = es.effects.status;
  const lines = useMemo(() => asLines(effects), [effects]);
  return (
    <div className="flex w-full flex-col gap-1 pl-4">
      <p className="text-wiki-muted text-xs">{t.templateHint}</p>
      <EffectLinesEditor
        lines={lines}
        targets={targets}
        recipe={recipe}
        canHide={false}
        readOnly={false}
        onSave={(next: EffectLineInput[]): Promise<EffectOutcome> => {
          onChange(next.map(({ target, step, value }) => ({ target, step, value })));
          return Promise.resolve({ ok: true });
        }}
      />
    </div>
  );
}

/**
 * En el menú de un estado de la ficha: lo que le puso el molde (solo se lee) y lo que le suman el
 * dueño o el GM en esta ficha (que se edita; el GM puede ocultar el origen).
 */
export function SheetStatusEffects({
  templateEffects,
  lines,
  targets,
  recipe,
  isGm,
  onSave,
}: {
  templateEffects: readonly StatusEffect[];
  /** Los renglones de esta ficha sobre el estado. */
  lines: readonly EditableLine[];
  targets: readonly EffectTarget[];
  recipe: EffectRecipe;
  isGm: boolean;
  onSave: (lines: EffectLineInput[]) => Promise<EffectOutcome>;
}) {
  const t = es.effects.status;
  const fromTemplate = useMemo(() => asLines(templateEffects), [templateEffects]);
  return (
    <section aria-label={t.title} className="flex flex-col gap-1.5">
      <h4 className="text-wiki-muted text-xs font-semibold tracking-wide uppercase">{t.title}</h4>
      {fromTemplate.length > 0 && (
        <div className="flex flex-col gap-0.5">
          <p className="text-wiki-muted text-xs">{t.fromTemplate}</p>
          <EffectLinesEditor
            lines={fromTemplate}
            targets={targets}
            recipe={recipe}
            canHide={false}
            readOnly
            onSave={onSave}
          />
        </div>
      )}
      <div className="flex flex-col gap-0.5">
        {fromTemplate.length > 0 && <p className="text-wiki-muted text-xs">{t.own}</p>}
        <EffectLinesEditor
          lines={lines}
          targets={targets}
          recipe={recipe}
          canHide={isGm}
          readOnly={false}
          onSave={onSave}
        />
      </div>
    </section>
  );
}
