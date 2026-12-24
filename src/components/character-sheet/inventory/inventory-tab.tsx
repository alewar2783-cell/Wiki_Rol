"use client";

import { useState } from "react";
import { ArrowsLeftRightIcon } from "@/components/icons/arrows-left-right";
import type { ImageInfo } from "@/server/queries/assets";
import { es } from "@/i18n/es";
import { OBJECTS_MODULE } from "@/lib/sheets/definition";
import type { CatalogItem, SheetInventory, SheetItem } from "@/lib/sheets/inventory";
import type { SheetField, SheetModule } from "@/lib/sheets/variables";
import { LightningIcon } from "@/components/icons/lightning";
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

// La pestaña Inventario, como en el diseño aprobado: la economía en una fila, el muñeco de lo
// equipado con su lista rápida y la tabla de objetos; al final, lo borrado. Quien mira recibe solo los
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
  figure = null,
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
  /** El retrato del personaje, para el medio del equipamiento. */
  figure?: ImageInfo | null;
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
  const [converting, setConverting] = useState(false);
  const canConvert = context.canEdit && coins.length >= 2;
  return (
    <div className="flex flex-col gap-[22px]">
      <Transfers
        worldSlug={worldSlug}
        incoming={inventory.incoming}
        outgoing={inventory.outgoing}
        canEdit={context.canEdit}
      />
      {economy.length > 0 && (
        <div className="flex flex-col gap-2.5">
          {economy.map((module, index) => (
            <SheetModuleView
              key={module.id}
              module={module}
              fields={fieldsOf(module.id).filter((field) => field.kind !== "slot")}
              context={context}
              foldIn={sheetId}
              variant="tiles"
              headerActions={
                canConvert && index === economy.length - 1 ? (
                  <button
                    type="button"
                    aria-expanded={converting}
                    onClick={() => setConverting(!converting)}
                    className="btn btn-sm"
                  >
                    <ArrowsLeftRightIcon size={15} aria-hidden />
                    {t.convert.open}
                  </button>
                ) : null
              }
              footer={
                canConvert && converting && index === economy.length - 1 ? (
                  <ConvertForm
                    worldSlug={worldSlug}
                    sheetId={sheetId}
                    coins={coins}
                    onClose={() => setConverting(false)}
                  />
                ) : null
              }
            />
          ))}
        </div>
      )}
      <EquippedSlots
        sheetId={sheetId}
        modules={others}
        fields={fields}
        items={items}
        context={context}
        figure={figure}
        change={change}
        itemErrors={itemErrors}
      />
      {context.effects && equipped.length > 0 && (
        <FoldCard
          title={t.equipmentEffects}
          icon={<LightningIcon size={16} aria-hidden />}
          count={equipped.length}
          folded={layout.folded("inventory:effects")}
          onToggle={() => layout.toggleFold("inventory:effects")}
        >
          <EquipmentEffects items={items} context={context} />
        </FoldCard>
      )}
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
