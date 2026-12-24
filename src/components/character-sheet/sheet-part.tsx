"use client";

import { type ReactNode, useCallback, useMemo } from "react";
import { ArrowLeftIcon } from "@/components/icons/arrow-left";
import { useIsSidePanel, useRouter } from "@/components/panels/panel-context";
import { useOptionalWorkspace } from "@/components/panels/workspace";
import { useSheetEvents } from "@/components/sheet/live-sheet";
import { es } from "@/i18n/es";
import { parsePanelHref } from "@/lib/panels/routes";
import { sheetPath } from "@/lib/sheet-path";
import {
  abilityCategories,
  type AbilitySummary,
  type SheetAbilities,
  type SheetAbility,
} from "@/lib/sheets/abilities";
import { resourceMaxes } from "@/lib/sheets/ability-use";
import { effectTargets, resolveSheetEffects, type SheetEffects } from "@/lib/sheets/effects";
import type { SheetInventory, SheetItem } from "@/lib/sheets/inventory";
import type { SheetView } from "@/lib/sheets/variables";
import { updateAbility } from "@/server/actions/abilities";
import { type AbilityChange, AbilityPanel } from "./abilities/ability-panel";
import { useAbilityUse } from "./abilities/use-ability";
import { UseConfirmDialog } from "./abilities/use-confirm-dialog";
import { useItemChanges, useItemSaver } from "./inventory/item-changes";
import { SheetItemPanel } from "./inventory/item-panel";
import { SheetLinksProvider } from "./sheet-links";

// Un objeto o una habilidad de una ficha, solo, en su propio panel. Es la misma pantalla que se abre al lado de la ficha y
// la que se ve al entrar directo a su dirección. Lo que cambia acá se ve en la ficha en cuanto se guarda, y al revés.

const NO_ITEMS: SheetItem[] = [];

type Shared = {
  worldSlug: string;
  sheet: SheetView;
  canEdit: boolean;
  isGm: boolean;
  inventory: SheetInventory | null;
  effects: SheetEffects | null;
  /** Los bloques de su página, si tiene una y quien mira la puede leer. */
  page: ReactNode;
};

/** El marco: la vuelta a la ficha y los cambios que hacen los demás. */
function Part({
  worldSlug,
  sheet,
  saving,
  children,
}: Pick<Shared, "worldSlug" | "sheet"> & { saving: boolean; children: ReactNode }) {
  const router = useRouter();
  const aside = useIsSidePanel();
  const workspace = useOptionalWorkspace();
  const sheetHref = sheetPath(worldSlug, sheet.id);
  // Con la ficha abierta al lado, el aviso ya lo escucha ella y renueva los dos
  const sheetOpen =
    workspace !== null &&
    [workspace.main, ...workspace.state.side].some((href) => {
      const route = parsePanelHref(worldSlug, href);
      return route?.kind === "sheet" && route.id === sheet.id;
    });
  useSheetEvents(sheetOpen ? null : sheet.pageId, router.refresh);
  return (
    <SheetLinksProvider worldSlug={worldSlug} sheetId={sheet.id}>
      <div data-sheet-saving={saving ? "yes" : "no"} className="flex flex-col gap-3.5">
        {/* En PC, al lado de la ficha, alcanza con la X del panel */}
        <button
          type="button"
          onClick={() => router.push(sheetHref, { scroll: false })}
          className={`text-wiki-link flex min-h-9 items-center gap-1.5 self-start text-sm hover:underline pointer-coarse:min-h-11 ${
            aside && sheetOpen ? "md:hidden" : ""
          }`}
        >
          <ArrowLeftIcon size={16} aria-hidden />
          {es.inventory.form.backToSheet}
        </button>
        {children}
      </div>
    </SheetLinksProvider>
  );
}

export function SheetItemScreen({
  worldSlug,
  sheet,
  canEdit,
  isGm,
  inventory,
  effects,
  page,
  itemId,
}: Shared & { itemId: string }) {
  const changes = useItemChanges(inventory?.items ?? NO_ITEMS, worldSlug, sheet.fields);
  const item = changes.items.find((one) => one.id === itemId);
  const targets = useMemo(() => effectTargets(sheet.fields), [sheet.fields]);
  const lines = useMemo(
    () =>
      (effects?.lines ?? []).filter(
        (line) => line.sourceKind === "item" && line.sourceId === itemId,
      ),
    [effects, itemId],
  );
  if (!item || !inventory) return null;
  return (
    <Part worldSlug={worldSlug} sheet={sheet} saving={changes.saving}>
      <SheetItemPanel
        worldSlug={worldSlug}
        item={item}
        closeHref={sheetPath(worldSlug, sheet.id)}
        canEdit={canEdit}
        isGm={isGm}
        showPage={sheet.viewer !== "mate"}
        options={inventory.options}
        mates={inventory.mates}
        slots={sheet.fields.filter((field) => field.kind === "slot")}
        change={changes.change}
        error={changes.errors[item.id]}
        page={page}
        effects={effects ? { lines, targets, recipe: effects.recipe } : null}
      />
    </Part>
  );
}

export function SheetAbilityScreen({
  worldSlug,
  sheet,
  canEdit,
  isGm,
  inventory,
  effects,
  page,
  abilityId,
  abilities,
  locked,
  combatEnabled,
}: Shared & {
  abilityId: string;
  abilities: SheetAbilities;
  locked: string[];
  /** El mundo usa el sistema de combate Rolleandou. */
  combatEnabled: boolean;
}) {
  const items = inventory?.items ?? NO_ITEMS;
  const save = useCallback(
    (id: string, patch: AbilityChange) => updateAbility({ worldSlug, id, patch }),
    [worldSlug],
  );
  const changes = useItemSaver<AbilitySummary | SheetAbility, AbilityChange>(
    abilities.abilities,
    save,
  );
  const ability = changes.items.find((one) => one.id === abilityId);
  const targets = useMemo(() => effectTargets(sheet.fields), [sheet.fields]);
  const resolved = useMemo(
    () =>
      resolveSheetEffects(
        sheet.fields,
        locked,
        effects,
        items,
        changes.items.flatMap((one) =>
          "isActive" in one ? [{ id: one.id, isActive: one.isActive }] : [],
        ),
      ),
    [sheet.fields, locked, effects, items, changes.items],
  );
  const maxes = useMemo(
    () => resourceMaxes(sheet.fields, resolved.variables),
    [sheet.fields, resolved.variables],
  );
  const use = useAbilityUse({ worldSlug, sheetId: sheet.id, maxes });
  if (!ability) return null;
  return (
    <Part worldSlug={worldSlug} sheet={sheet} saving={changes.saving}>
      {use.notice && (
        <p
          role={use.notice.ok ? "status" : "alert"}
          className={`text-sm ${use.notice.ok ? "text-wiki-muted" : "text-wiki-danger"}`}
        >
          {use.notice.text}
        </p>
      )}
      {use.confirm && (
        <UseConfirmDialog
          message={use.confirm.message}
          onConfirm={use.confirmUse}
          onCancel={use.cancelUse}
        />
      )}
      <AbilityPanel
        worldSlug={worldSlug}
        sheetId={sheet.id}
        ability={ability}
        closeHref={sheetPath(worldSlug, sheet.id)}
        canEdit={canEdit}
        isGm={isGm}
        showPage={sheet.viewer !== "mate"}
        categories={abilityCategories(abilities.categories, [
          ...abilities.extraCategories,
          ...changes.items.flatMap((one) => one.category ?? []),
        ])}
        change={changes.change}
        error={changes.errors[ability.id]}
        page={page}
        costContext={{ fields: sheet.fields, items }}
        use={canEdit ? use : null}
        effects={{ targets, recipe: resolved.recipe }}
        combatEnabled={combatEnabled}
      />
    </Part>
  );
}
