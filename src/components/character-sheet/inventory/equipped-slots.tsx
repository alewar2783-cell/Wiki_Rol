"use client";

import { PersonArmsSpreadIcon } from "@/components/icons/person-arms-spread";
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
import type { ModuleContext } from "../sheet-module";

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
  const slotCard = (slot: (typeof usage)[number]) => {
    const error = context.errors[slot.fieldId];
    return (
      <div
        key={slot.fieldId}
        data-sheet-slot={slot.key}
        className="bg-wiki-canvas flex min-w-0 flex-col gap-0.5 rounded-[var(--wiki-radius-panel)] px-3 py-2"
      >
        <div className="flex items-center justify-between gap-2">
          <span className="text-wiki-muted min-w-0 truncate text-[10.5px] font-bold tracking-[.08em] uppercase">
            {slot.label}
          </span>
          <span
            className={`flex items-center gap-1 text-xs tabular-nums ${
              slot.over ? "text-wiki-danger font-semibold" : "text-wiki-muted"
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
                onInvalid={() => context.actions.onError(slot.fieldId, es.sheets.errors.invalid)}
              />
            ) : (
              slot.capacity
            )}
          </span>
        </div>
        {slot.items.length > 0 ? (
          <ItemLinks items={slot.items} />
        ) : (
          <span className="text-wiki-muted text-sm">—</span>
        )}
        {error && (
          <p role="alert" className="text-wiki-danger text-xs">
            {error}
          </p>
        )}
      </div>
    );
  };
  // El muñeco: los espacios a los dos lados de la figura (los vacíos, si no se cambian, en una línea)
  const shown = groups.flatMap(({ slots }) => (canChangeLimit ? slots : splitSlots(slots).filled));
  const free = canChangeLimit ? [] : groups.flatMap(({ slots }) => splitSlots(slots).free);
  const half = Math.ceil(shown.length / 2);
  return (
    <section aria-label={es.inventory.equipped} className="flex flex-col gap-3">
      <h2 className="font-display text-wiki-title text-[22px] leading-tight font-bold">
        {es.inventory.equipped}
      </h2>
      {shown.length > 0 && (
        <div className="grid items-start gap-2.5 pane-md:grid-cols-[1fr_140px_1fr]">
          <div className="flex flex-col gap-2.5">{shown.slice(0, half).map(slotCard)}</div>
          <div
            aria-hidden
            className="bg-wiki-canvas text-wiki-muted hidden h-full min-h-48 place-items-center rounded-[var(--wiki-radius-panel)] pane-md:grid"
          >
            <PersonArmsSpreadIcon size={96} className="opacity-60" />
          </div>
          <div className="flex flex-col gap-2.5">{shown.slice(half).map(slotCard)}</div>
        </div>
      )}
      {free.length > 0 && (
        <p className="text-wiki-muted text-xs">
          {es.inventory.freeSlots}: {free.map((slot) => slot.label).join(", ")}
        </p>
      )}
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
