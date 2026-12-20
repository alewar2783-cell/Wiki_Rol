"use client";

import Link from "next/link";
import { es } from "@/i18n/es";
import {
  atLeastZero,
  openItemHref,
  type SheetItem,
  slotUsage,
  unslottedEquipped,
} from "@/lib/sheets/inventory";
import type { SheetField, SheetModule } from "@/lib/sheets/variables";
import { splitSlots } from "@/lib/sheets/equipment";
import { NumberBox } from "../sheet-field";
import { type ModuleContext, ModuleHeader } from "../sheet-module";

// Lo que el personaje lleva puesto, por espacio. Si el GM baja un límite por debajo de lo usado no
// se desequipa nada: se ve en rojo y no entra nada más.

function ItemLinks({ items }: { items: SheetItem[] }) {
  return items.length > 0 ? (
    <ul className="flex flex-col">
      {items.map((item) => (
        <li key={item.id} className="min-w-0 truncate">
          <Link
            href={openItemHref(item.id)}
            scroll={false}
            className="text-wiki-link text-sm hover:underline"
          >
            {item.name}
          </Link>
        </li>
      ))}
    </ul>
  ) : null;
}

export function EquippedSlots({
  modules,
  fields,
  items,
  context,
}: {
  modules: SheetModule[];
  fields: SheetField[];
  items: SheetItem[];
  context: ModuleContext;
}) {
  const usage = slotUsage(fields, items);
  const loose = unslottedEquipped(fields, items);
  const groups = modules
    .map((module) => ({ module, slots: usage.filter((slot) => slot.moduleId === module.id) }))
    .filter((group) => group.slots.length > 0);
  if (groups.length === 0 && loose.length === 0) return null;
  const canChangeLimit = context.isGm && context.canEdit;
  return (
    <section aria-label={es.inventory.equipped} className="flex flex-col gap-3">
      <h2 className="font-display text-wiki-title text-lg font-semibold">
        {es.inventory.equipped}
      </h2>
      {groups.map(({ module, slots }) => (
        <section key={module.id} aria-label={module.label} className="flex flex-col gap-1">
          <ModuleHeader module={module} context={context} />
          <div className="grid gap-2 pane-sm:grid-cols-2 pane-lg:grid-cols-3">
            {(canChangeLimit ? slots : splitSlots(slots).filled).map((slot) => {
              const error = context.errors[slot.fieldId];
              return (
                <div
                  key={slot.fieldId}
                  data-sheet-slot={slot.key}
                  className="border-wiki-border rounded-wiki flex min-w-0 flex-col gap-0.5 border p-2"
                >
                  <div className="flex items-center justify-between gap-2 text-sm">
                    <span className="min-w-0 truncate">{slot.label}</span>
                    <span
                      className={`flex items-center gap-1 tabular-nums ${
                        slot.over ? "text-wiki-danger font-semibold" : ""
                      }`}
                    >
                      {slot.used}/
                      {canChangeLimit ? (
                        <NumberBox
                          label={es.inventory.limitOf(slot.label)}
                          value={slot.capacity}
                          disabled={false}
                          min={0}
                          onCommit={(value) =>
                            context.actions.onChange(slot.fieldId, { capacity: atLeastZero(value) })
                          }
                          onInvalid={() =>
                            context.actions.onError(slot.fieldId, es.sheets.errors.invalid)
                          }
                        />
                      ) : (
                        slot.capacity
                      )}
                    </span>
                  </div>
                  <ItemLinks items={slot.items} />
                  {error && (
                    <p role="alert" className="text-wiki-danger text-xs">
                      {error}
                    </p>
                  )}
                </div>
              );
            })}
          </div>
          {!canChangeLimit && splitSlots(slots).free.length > 0 && (
            <p className="text-wiki-muted text-xs">
              {es.inventory.freeSlots}:{" "}
              {splitSlots(slots)
                .free.map((slot) => slot.label)
                .join(", ")}
            </p>
          )}
        </section>
      ))}
      {/* Si ninguno de los equipados tiene espacio, la lista solo repetiría la tabla de objetos */}
      {loose.length > 0 && items.some((item) => item.equipped && !loose.includes(item)) && (
        <section aria-label={es.inventory.noSlot} className="flex flex-col gap-1">
          <h3 className="text-wiki-muted border-wiki-border border-b pb-0.5 text-xs font-semibold tracking-wide uppercase">
            {es.inventory.noSlot}
          </h3>
          <ItemLinks items={loose} />
        </section>
      )}
    </section>
  );
}
