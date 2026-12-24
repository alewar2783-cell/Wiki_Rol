"use client";

import { es } from "@/i18n/es";
import type { SheetItem } from "@/lib/sheets/inventory";

/** En qué espacio va un objeto. Se guarda al elegir. */
export function SlotSelect({
  item,
  slots,
  onChange,
}: {
  item: Pick<SheetItem, "name" | "slotKey">;
  slots: readonly { key: string; label: string }[];
  onChange: (slotKey: string | null) => void;
}) {
  // Un espacio que esta ficha ya no tiene se nombra igual: si no, parecería que no eligió ninguno
  const gone = item.slotKey !== null && !slots.some((slot) => slot.key === item.slotKey);
  return (
    <select
      aria-label={es.inventory.slotOf(item.name)}
      value={item.slotKey ?? ""}
      onChange={(event) => onChange(event.target.value || null)}
      className="border-wiki-border bg-wiki-control rounded-wiki h-9 max-w-44 min-w-0 border px-2 text-sm pointer-coarse:h-11"
    >
      <option value="">{es.inventory.noSlot}</option>
      {slots.map((slot) => (
        <option key={slot.key} value={slot.key}>
          {slot.label}
        </option>
      ))}
      {gone && <option value={item.slotKey ?? ""}>{item.slotKey}</option>}
    </select>
  );
}
