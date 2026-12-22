"use client";

import type { ImageInfo } from "@/server/queries/assets";
import { es } from "@/i18n/es";
import { OBJECTS_MODULE } from "@/lib/sheets/definition";
import type { CatalogItem, SheetInventory, SheetItem } from "@/lib/sheets/inventory";
import type { SheetField, SheetModule } from "@/lib/sheets/variables";
import { ShieldCheckIcon } from "@/components/icons/shield-check";
import { FoldCard } from "../fold-card";
import { type ModuleContext, SheetModuleView } from "../sheet-module";
import { useSheetLayout } from "../use-sheet-layout";
import { ConvertForm } from "./convert-form";
import { DeletedItems } from "./deleted-items";
import { EquipmentEffects } from "./equipment-effects";
import { EquippedSlots } from "./equipped-slots";
import type { ItemChange } from "./item-changes";
import { ItemsTable } from "./items-table";
import { Transfers } from "./transfers";

// La pestaña Inventario, como en el diseño aprobado: la economía y lo equipado con sus efectos arriba,
// luego el muñeco de lo equipado y la tabla de objetos; al final, lo borrado. Quien mira recibe solo los
// módulos que puede ver: si `objetos` no es público para un compañero, la tabla no se dibuja.

export function InventoryTab({
  worldSlug,
  sheetId,
  modules,
  fields,
  inventory,
  items,
  catalog,
  itemErrors,
  change,
  invalid,
  context,
  images = {},
}: {
  worldSlug: string;
  sheetId: string;
  /** Los módulos del grupo inventario. */
  modules: SheetModule[];
  fields: SheetField[];
  inventory: SheetInventory;
  /** Los objetos con lo que se está guardando. */
  items: SheetItem[];
  catalog: CatalogItem[];
  itemErrors: Record<string, string>;
  change: (id: string, patch: ItemChange) => void;
  invalid: (id: string) => void;
  context: ModuleContext;
  /** La imagen de cada objeto que tiene una, por su id. */
  images?: Record<string, ImageInfo>;
}) {
  const objects = modules.find((module) => module.key === OBJECTS_MODULE);
  const others = modules.filter((module) => module !== objects);
  const fieldsOf = (moduleId: string) => fields.filter((field) => field.moduleId === moduleId);
  const economy = others.filter((module) => {
    const own = fieldsOf(module.id);
    return !module.hud && (own.length === 0 || own.some((field) => field.kind !== "slot"));
  });
  const coins = economy
    .flatMap((module) => fieldsOf(module.id))
    .filter((field) => field.config.coin_value !== undefined);

  const layout = useSheetLayout(sheetId);
  const equipped = items.filter((item) => item.equipped);
  const t = es.inventory;
  return (
    <div className="flex flex-col gap-[22px]">
      <Transfers
        worldSlug={worldSlug}
        incoming={inventory.incoming}
        outgoing={inventory.outgoing}
        canEdit={context.canEdit}
      />
      {(economy.length > 0 || (context.effects && equipped.length > 0)) && (
        <div className="grid items-start gap-3.5 pane-xl:grid-cols-2">
          {economy.length > 0 && (
            <section aria-label={t.economy} className="flex flex-col gap-2">
              {economy.map((module) => (
                <SheetModuleView
                  key={module.id}
                  module={module}
                  fields={fieldsOf(module.id).filter((field) => field.kind !== "slot")}
                  context={context}
                  foldIn={sheetId}
                  variant="tiles"
                  narrow
                />
              ))}
              {context.canEdit && coins.length >= 2 && (
                <ConvertForm worldSlug={worldSlug} sheetId={sheetId} coins={coins} />
              )}
            </section>
          )}
          {context.effects && equipped.length > 0 && (
            <FoldCard
              title={t.equipmentEffects}
              icon={<ShieldCheckIcon size={16} aria-hidden />}
              folded={layout.folded("inventory:effects")}
              onToggle={() => layout.toggleFold("inventory:effects")}
            >
              <section aria-label={t.equipmentEffects}>
                <EquipmentEffects items={items} context={context} />
              </section>
            </FoldCard>
          )}
        </div>
      )}
      <EquippedSlots modules={others} fields={fields} items={items} context={context} />
      {objects && (
        <ItemsTable
          worldSlug={worldSlug}
          sheetId={sheetId}
          module={objects}
          items={items}
          options={inventory.options}
          catalog={catalog}
          context={context}
          change={change}
          invalid={invalid}
          errors={itemErrors}
          images={images}
        />
      )}
      <DeletedItems worldSlug={worldSlug} items={inventory.deleted} canEdit={context.canEdit} />
    </div>
  );
}
