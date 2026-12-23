"use client";

import { TrashIcon } from "@/components/icons/trash";
import { useRouter } from "@/components/panels/panel-context";
import { type ReactNode, useState, useTransition } from "react";
import { es } from "@/i18n/es";
import { LinkedText } from "@/components/links/linked-text";
import { SparkleIcon } from "@/components/icons/sparkle";
import {
  type AbilitySummary,
  categoryLabel,
  type CostContext,
  costSummary,
  type SheetAbility,
} from "@/lib/sheets/abilities";
import { natureOf } from "@/lib/sheets/ability-nature";
import { visibleLines } from "../effects/effect-lines-model";
import { EditToggle, NatureTag, PanelSection, panelTag } from "../panel-parts";
import {
  deleteAbility,
  ensureAbilityPage,
  saveAbilityToCatalog,
  setAbilityCombat,
  setAbilityHidden,
  setAbilityNature,
} from "@/server/actions/abilities";
import { ItemPage } from "../inventory/item-page";
import { ItemPanel } from "../inventory/item-panel";
import type { EffectTarget } from "@/lib/sheets/effects";
import type { EffectRecipe } from "@/lib/sheets/effects-recipe";
import { AbilityEffects } from "./ability-effects";
import { AbilityForm, type AbilityFormValues } from "./ability-form";
import { CombatForm } from "./combat-form";
import { StarToggle } from "./favorite-abilities";
import { AbilityRules } from "./ability-rules";
import type { AbilityUse } from "./use-ability";
import { UseButton } from "./use-button";

// Una habilidad abierta, sin salir de la ficha: la dirección suma ?habilidad=<id>, para poder recargar
// o compartir el enlace. Se ve en su propia pestaña de la ficha.

export type AbilityChange = Partial<
  Pick<
    SheetAbility,
    | "name"
    | "category"
    | "level"
    | "rangeText"
    | "description"
    | "costs"
    | "usesMax"
    | "recovery"
    | "isActive"
    | "starred"
    | "notify"
    | "useName"
    | "useKind"
    | "useRounds"
    | "useMode"
  >
> & { usesCurrent?: number };

function isFull(ability: AbilitySummary | SheetAbility): ability is SheetAbility {
  return "costs" in ability;
}

/** Borrar lleva la habilidad a Habilidades borradas: se puede restaurar. */
function DeleteAbility({
  worldSlug,
  ability,
  closeHref,
}: {
  worldSlug: string;
  ability: AbilitySummary;
  closeHref: string;
}) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [busy, startTransition] = useTransition();
  return (
    <>
      <button
        type="button"
        disabled={busy}
        onClick={() => {
          if (!window.confirm(es.abilities.form.deleteConfirm(ability.name))) return;
          setError(null);
          startTransition(async () => {
            const outcome = await deleteAbility({ worldSlug, id: ability.id });
            if (!outcome.ok) {
              setError(outcome.error);
              return;
            }
            router.replace(closeHref, { scroll: false });
            router.refresh();
          });
        }}
        className="text-wiki-danger flex items-center gap-1 text-sm hover:underline disabled:opacity-50"
      >
        <TrashIcon size={14} aria-hidden /> {es.abilities.form.delete}
      </button>
      {error && (
        <p role="alert" className="text-wiki-danger text-xs">
          {error}
        </p>
      )}
    </>
  );
}

/** El camino inverso al catálogo, solo para el GM: queda oculta hasta que la publique. */
function SaveToCatalog({ worldSlug, id }: { worldSlug: string; id: string }) {
  const t = es.abilities.catalog;
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, startTransition] = useTransition();
  return (
    <>
      <button
        type="button"
        disabled={busy}
        onClick={() => {
          setMessage(null);
          startTransition(async () => {
            const outcome = await saveAbilityToCatalog({ worldSlug, id });
            setMessage(
              outcome.ok ? { ok: true, text: t.saved } : { ok: false, text: outcome.error },
            );
          });
        }}
        className="text-wiki-link text-sm hover:underline disabled:opacity-50"
      >
        {t.saveTo}
      </button>
      {message && (
        <p
          role={message.ok ? "status" : "alert"}
          className={`text-xs ${message.ok ? "text-wiki-muted" : "text-wiki-danger"}`}
        >
          {message.text}
        </p>
      )}
    </>
  );
}

/** Solo el GM oculta una habilidad: el jugador no la recibe nunca. */
function HideAbility({ worldSlug, ability }: { worldSlug: string; ability: SheetAbility }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [busy, startTransition] = useTransition();
  return (
    <div className="flex flex-col gap-0.5">
      <label className="flex items-center gap-1 text-sm">
        <input
          type="checkbox"
          disabled={busy}
          checked={ability.isHidden}
          onChange={(event) => {
            setError(null);
            startTransition(async () => {
              const outcome = await setAbilityHidden({
                worldSlug,
                id: ability.id,
                hidden: event.target.checked,
              });
              if (outcome.ok) router.refresh();
              else setError(outcome.error);
            });
          }}
        />
        {es.abilities.form.hide}
      </label>
      {ability.isHidden && (
        <p className="text-wiki-muted text-xs">{es.abilities.form.hiddenNote}</p>
      )}
      {error && (
        <p role="alert" className="text-wiki-danger text-xs">
          {error}
        </p>
      )}
    </div>
  );
}

/** Activa, Pasiva o sin decidir (entonces se lee del texto). */
function AbilityNatureSelect({ worldSlug, ability }: { worldSlug: string; ability: SheetAbility }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [busy, startTransition] = useTransition();
  return (
    <label className="flex flex-wrap items-center gap-2 text-sm">
      {es.abilities.natureLabel}
      <select
        disabled={busy}
        value={ability.nature ?? ""}
        onChange={(event) => {
          const value = event.target.value;
          setError(null);
          startTransition(async () => {
            const outcome = await setAbilityNature({
              worldSlug,
              id: ability.id,
              nature: value === "active" || value === "passive" ? value : null,
            });
            if (outcome.ok) router.refresh();
            else setError(outcome.error);
          });
        }}
        className="border-wiki-border bg-wiki-bg rounded-wiki border px-2 py-1 text-sm"
      >
        <option value="">{es.abilities.natureUnset}</option>
        <option value="active">{es.abilities.nature.active}</option>
        <option value="passive">{es.abilities.nature.passive}</option>
      </select>
      {error && (
        <span role="alert" className="text-wiki-danger text-xs">
          {error}
        </span>
      )}
    </label>
  );
}

/** Una habilidad de una ficha: sus datos y debajo su página. Un compañero ve solo los datos. */
export function AbilityPanel({
  worldSlug,
  sheetId,
  ability,
  closeHref,
  canEdit,
  isGm,
  showPage,
  categories,
  change,
  error,
  page,
  costContext,
  use,
  effects,
  combatEnabled = false,
  children,
}: {
  worldSlug: string;
  sheetId: string;
  ability: AbilitySummary | SheetAbility;
  closeHref: string;
  canEdit: boolean;
  isGm: boolean;
  showPage: boolean;
  categories: string[];
  change: (id: string, patch: AbilityChange) => void;
  error: string | undefined;
  /** Los bloques de la página, si ya tiene una. */
  page: ReactNode;
  /** Los recursos y objetos que una habilidad puede gastar. */
  costContext: CostContext;
  /** Usar y deshacer; nulo si quien mira no puede. */
  use: AbilityUse | null;
  /** Lo que un efecto puede cambiar y cómo (la receta de la ficha). */
  effects: { targets: readonly EffectTarget[]; recipe: EffectRecipe };
  /** El mundo usa el sistema de combate Rolleandou: se ofrece la sección «En combate». */
  combatEnabled?: boolean;
  children?: ReactNode;
}) {
  const full = isFull(ability) ? ability : null;
  const router = useRouter();
  const t = es.abilities;
  // Una habilidad recién creada no tiene nada para leer: se abre para completarla
  const [editing, setEditing] = useState(
    canEdit &&
      full !== null &&
      !full.description &&
      full.costs.length === 0 &&
      full.usesMax === null &&
      full.useKind === null &&
      full.passiveLines.length === 0,
  );
  const nature = natureOf(full ?? ability);
  const costs = full ? costSummary(full.costs, costContext) : "";
  // El interruptor sirve de algo solo si hay efectos que prender y apagar
  const hasPassive = full !== null && visibleLines(full.passiveLines).length > 0;
  return (
    <ItemPanel
      title={ability.name}
      closeHref={closeHref}
      icon={<SparkleIcon size={20} />}
      tags={
        <>
          {nature && <NatureTag nature={nature} />}
          {ability.category && <span className={panelTag}>{categoryLabel(ability.category)}</span>}
          {ability.level !== null && <span className={panelTag}>{t.level(ability.level)}</span>}
        </>
      }
      data={
        editing && full ? (
          <div className="flex flex-col gap-2">
            <PanelSection title={t.panel.basics} open>
              <AbilityForm
                worldSlug={worldSlug}
                sheetId={sheetId}
                ability={ability as AbilityFormValues}
                categories={categories}
                canEdit={canEdit}
                onChange={(patch) => change(ability.id, patch)}
                error={error}
              />
              <AbilityNatureSelect worldSlug={worldSlug} ability={full} />
            </PanelSection>
            <PanelSection title={t.panel.rules}>
              <AbilityRules
                ability={full}
                costContext={costContext}
                canEdit={canEdit}
                change={(patch) => change(full.id, patch)}
              />
            </PanelSection>
            <PanelSection title={t.panel.effects}>
              <AbilityEffects
                worldSlug={worldSlug}
                ability={full}
                targets={effects.targets}
                recipe={effects.recipe}
                canEdit={canEdit}
                isGm={isGm}
                change={(patch) => change(full.id, patch)}
              />
            </PanelSection>
            {combatEnabled && full.combat !== undefined && (
              <PanelSection title={t.combatForm.title}>
                <CombatForm
                  key={full.id}
                  value={full.combat}
                  canEdit={canEdit}
                  onSave={async (combat) => {
                    const outcome = await setAbilityCombat({
                      worldSlug,
                      source: "sheet",
                      id: full.id,
                      combat,
                    });
                    if (outcome.ok) router.refresh();
                    return outcome;
                  }}
                />
              </PanelSection>
            )}
            {children}
          </div>
        ) : (
          <>
            {(costs || ability.rangeText || (full && full.usesMax !== null)) && (
              <dl className="divide-wiki-line border-wiki-line flex flex-col divide-y border-y text-sm">
                {costs && <Fact label={t.costsEditor.title}>{costs}</Fact>}
                {ability.rangeText && <Fact label={t.form.range}>{ability.rangeText}</Fact>}
                {full && full.usesMax !== null && full.usesCurrent !== null && (
                  <Fact label={t.panel.uses}>{t.uses(full.usesCurrent, full.usesMax)}</Fact>
                )}
              </dl>
            )}
            {ability.description ? (
              <p className="text-[15px] leading-relaxed break-words whitespace-pre-wrap">
                <LinkedText text={ability.description} rolls={canEdit} />
              </p>
            ) : (
              canEdit && <p className="text-wiki-muted text-sm">{es.inventory.noDescription}</p>
            )}
            {full && hasPassive && (
              <label className="flex items-center gap-2 text-sm pointer-coarse:min-h-11">
                <input
                  type="checkbox"
                  disabled={!canEdit}
                  checked={full.isActive}
                  onChange={(event) => change(full.id, { isActive: event.target.checked })}
                  className="size-4"
                />
                {t.effects.active}
              </label>
            )}
            {error && (
              <p role="alert" className="text-wiki-danger text-xs">
                {error}
              </p>
            )}
          </>
        )
      }
      page={
        showPage && full && (full.pageId || editing) ? (
          <ItemPage
            pageId={full.pageId}
            ensure={canEdit ? () => ensureAbilityPage({ worldSlug, id: full.id }) : null}
          >
            {page}
          </ItemPage>
        ) : null
      }
      actions={
        full && (use || canEdit) ? (
          <>
            {use && (
              <UseButton ability={full} pending={use.busy} onUse={() => use.use(full.id)} large />
            )}
            {canEdit && (
              <>
                <EditToggle editing={editing} onToggle={() => setEditing(!editing)} />
                <StarToggle
                  name={full.name}
                  starred={full.starred}
                  disabled={false}
                  onToggle={() => change(full.id, { starred: !full.starred })}
                />
              </>
            )}
            {canEdit && editing && (
              <div className="border-wiki-line flex w-full flex-wrap items-center gap-3 border-t pt-3">
                {isGm && <HideAbility worldSlug={worldSlug} ability={full} />}
                {isGm && <SaveToCatalog worldSlug={worldSlug} id={full.id} />}
                <DeleteAbility worldSlug={worldSlug} ability={full} closeHref={closeHref} />
              </div>
            )}
          </>
        ) : null
      }
    />
  );
}

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex min-h-9 items-center justify-between gap-3 py-1">
      <dt className="text-wiki-muted shrink-0">{label}</dt>
      <dd className="min-w-0 text-right font-semibold break-words tabular-nums">{children}</dd>
    </div>
  );
}
