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
import { type EquipmentZone, itemZone, ZONES, zoneOf } from "@/lib/sheets/equipment-zones";
import { CrownIcon } from "@/components/icons/crown";
import { DiamondIcon } from "@/components/icons/diamond";
import { HandIcon } from "@/components/icons/hand";
import { ShieldCheckIcon } from "@/components/icons/shield-check";
import { SwordIcon } from "@/components/icons/sword";
import type { IconComponent } from "@/components/icons/icon";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { NumberBox } from "../sheet-field";
import type { ModuleContext } from "../sheet-module";

const ZONE_ICONS: Record<EquipmentZone, IconComponent> = {
  cabeza: CrownIcon,
  cuerpo: ShieldCheckIcon,
  brazos: HandIcon,
  armas: SwordIcon,
  piernas: PersonArmsSpreadIcon,
  reliquias: DiamondIcon,
};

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
  const [openZone, setOpenZone] = useState<EquipmentZone | null>(null);
  const t = es.inventory;
  useEffect(() => {
    if (!openZone) return;
    const close = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpenZone(null);
    };
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, [openZone]);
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
  // La figura en el medio y las zonas a los costados; cada zona abre una ventana con sus espacios
  const all = groups.flatMap(({ slots }) => slots);
  const byZone = new Map<EquipmentZone, typeof all>(ZONES.map((zone) => [zone, []]));
  for (const slot of all) byZone.get(zoneOf(slot.label))?.push(slot);
  // Lo equipado sin espacio también va a su zona (por tipo o por nombre)
  const looseIn = new Map<EquipmentZone, SheetItem[]>(ZONES.map((zone) => [zone, []]));
  for (const item of loose) looseIn.get(itemZone(item))?.push(item);
  const zones = ZONES.filter(
    (zone) => (byZone.get(zone)?.length ?? 0) > 0 || (looseIn.get(zone)?.length ?? 0) > 0,
  );
  const zoneButton = (zone: EquipmentZone) => {
    const slots = byZone.get(zone) ?? [];
    const worn = [...slots.flatMap((slot) => slot.items), ...(looseIn.get(zone) ?? [])];
    const Icon = ZONE_ICONS[zone];
    return (
      <button
        key={zone}
        type="button"
        data-equipment-zone={zone}
        onClick={() => setOpenZone(zone)}
        className="bg-wiki-canvas hover:bg-wiki-hover flex h-[92px] min-w-0 items-stretch gap-3 rounded-[var(--wiki-radius-panel)] p-2.5 text-left"
      >
        <span className="bg-wiki-panel/70 text-wiki-link grid aspect-square h-full shrink-0 place-items-center rounded-[var(--wiki-radius-panel)]">
          <Icon size={40} aria-hidden />
        </span>
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="flex items-center gap-1.5 text-sm font-semibold">
            <span className="flex-1 truncate">{t.zones[zone]}</span>
            <span className="text-wiki-muted text-xs tabular-nums">{worn.length}</span>
          </span>
          {worn.length === 0 ? (
            <span className="text-wiki-muted text-xs">{t.zoneFree}</span>
          ) : (
            <span className="text-wiki-text flex min-w-0 flex-col text-xs opacity-85">
              {worn.slice(0, 3).map((item) => (
                <span key={item.id} className="truncate">
                  {item.name}
                </span>
              ))}
              {worn.length > 3 && (
                <span className="text-wiki-muted">{t.zoneMore(worn.length - 3)}</span>
              )}
            </span>
          )}
        </span>
      </button>
    );
  };
  const half = Math.ceil(zones.length / 2);
  return (
    <section aria-label={t.equipped} className="flex flex-col gap-3">
      <h2 className="font-display text-wiki-title text-[22px] leading-tight font-bold">
        {t.equipped}
      </h2>
      {zones.length > 0 && (
        <div className="grid items-stretch gap-2.5 pane-md:grid-cols-[minmax(0,1fr)_120px_minmax(0,1fr)]">
          <div className="flex flex-col gap-2.5">{zones.slice(0, half).map(zoneButton)}</div>
          <div
            aria-hidden
            className="bg-wiki-canvas text-wiki-muted hidden min-h-48 place-items-center rounded-[var(--wiki-radius-panel)] pane-md:grid"
          >
            <PersonArmsSpreadIcon size={96} className="opacity-60" />
          </div>
          <div className="flex flex-col gap-2.5">{zones.slice(half).map(zoneButton)}</div>
        </div>
      )}
      {openZone &&
        createPortal(
          <div
            className="fixed inset-0 z-50 grid place-items-center bg-black/50 p-4"
            onClick={(event) => {
              if (event.target === event.currentTarget) setOpenZone(null);
            }}
          >
            <div
              role="dialog"
              aria-modal="true"
              aria-label={t.zoneTitle(t.zones[openZone])}
              className="bg-wiki-bg border-wiki-border rounded-wiki flex max-h-[85vh] w-[min(560px,100%)] flex-col gap-3 overflow-auto border p-4 shadow-xl"
            >
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-display text-wiki-title text-lg font-bold">
                  {t.zoneTitle(t.zones[openZone])}
                </h3>
                <button
                  type="button"
                  autoFocus
                  onClick={() => setOpenZone(null)}
                  className="text-wiki-link text-sm hover:underline"
                >
                  {t.zoneClose}
                </button>
              </div>
              <div className="grid gap-2.5 pane-md:grid-cols-2">
                {(byZone.get(openZone) ?? []).map(slotCard)}
              </div>
              {(looseIn.get(openZone)?.length ?? 0) > 0 && (
                <section aria-label={t.noSlot} className="flex flex-col gap-1">
                  <h4 className="text-wiki-muted text-xs font-semibold tracking-wide uppercase">
                    {t.noSlot}
                  </h4>
                  <ItemLinks items={looseIn.get(openZone) ?? []} />
                </section>
              )}
            </div>
          </div>,
          document.body,
        )}
    </section>
  );
}
