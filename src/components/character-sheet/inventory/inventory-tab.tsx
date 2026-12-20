"use client";

import { es } from "@/i18n/es";
import { OBJECTS_MODULE } from "@/lib/sheets/definition";
import type { CatalogItem, SheetInventory, SheetItem } from "@/lib/sheets/inventory";
import type { SheetField, SheetModule } from "@/lib/sheets/variables";
import { type ModuleContext, SheetModuleView } from "../sheet-module";
import { ConvertForm } from "./convert-form";
import { DeletedItems } from "./deleted-items";
import { EquipmentEffects } from "./equipment-effects";
import { EquippedSlots } from "./equipped-slots";
import type { ItemChange } from "./item-changes";
import { ItemsTable } from "./items-table";
import { Transfers } from "./transfers";

// La pestaña Inventario: economía, lo equipado, la tabla y lo borrado. Quien mira recibe solo los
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

  return (
    <div className="flex flex-col gap-6">
      <Transfers
        worldSlug={worldSlug}
        incoming={inventory.incoming}
        outgoing={inventory.outgoing}
        canEdit={context.canEdit}
      />
      {economy.length > 0 && (
        <section aria-label={es.inventory.economy} className="flex flex-col gap-2">
          <div className="grid gap-4 pane-xl:grid-cols-2">
            {economy.map((module) => (
              <SheetModuleView
                key={module.id}
                module={module}
                fields={fieldsOf(module.id).filter((field) => field.kind !== "slot")}
                context={context}
              />
            ))}
          </div>
          {context.canEdit && coins.length >= 2 && (
            <ConvertForm worldSlug={worldSlug} sheetId={sheetId} coins={coins} />
          )}
        </section>
      )}
      {context.effects && items.some((item) => item.equipped) && (
        <section aria-label={es.inventory.equipmentEffects} className="flex flex-col gap-1">
          <h2 className="font-display text-wiki-title text-lg font-semibold">
            {es.inventory.equipmentEffects}
          </h2>
          <EquipmentEffects items={items} context={context} />
        </section>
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
        />
      )}
      <DeletedItems worldSlug={worldSlug} items={inventory.deleted} canEdit={context.canEdit} />
    </div>
  );
}
