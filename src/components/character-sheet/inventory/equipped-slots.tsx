"use client";

import { PersonArmsSpreadIcon } from "@/components/icons/person-arms-spread";
import Link from "next/link";
import { es } from "@/i18n/es";
import { useSheetLinks } from "../sheet-links";
import { atLeastZero, type SheetItem, slotUsage, unslottedEquipped } from "@/lib/sheets/inventory";
import type { SheetField, SheetModule } from "@/lib/sheets/variables";
import { type EquipmentZone, itemZone, ZONES, zoneOf } from "@/lib/sheets/equipment-zones";
import { CrownIcon } from "@/components/icons/crown";
import { DiamondIcon } from "@/components/icons/diamond";
import { HandIcon } from "@/components/icons/hand";
import { ShieldCheckIcon } from "@/components/icons/shield-check";
import { SwordIcon } from "@/components/icons/sword";
import { XIcon } from "@/components/icons/x";
import type { IconComponent } from "@/components/icons/icon";
import { type ReactNode, useEffect, useState } from "react";
import { createPortal } from "react-dom";
import type { ImageInfo } from "@/server/queries/assets";
import { FoldSection } from "../fold-section";
import { sheetCard, sheetTile } from "../look";
import { NumberBox } from "../sheet-field";
import type { ModuleContext } from "../sheet-module";
import type { ItemChange } from "./item-changes";
import { SlotSelect } from "./slot-select";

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

function ItemLinks({
  items,
  extra,
}: {
  items: SheetItem[];
  /** Lo que va al lado de cada uno: quitarlo o elegirle un espacio. */
  extra?: (item: SheetItem) => ReactNode;
}) {
  const { itemHref } = useSheetLinks();
  return items.length > 0 ? (
    <ul className="flex flex-col">
      {items.map((item) => (
        <li key={item.id} className="flex min-w-0 items-center gap-2">
          <Link
            href={itemHref(item.id)}
            scroll={false}
            className="text-wiki-link min-w-0 flex-1 truncate text-sm hover:underline"
          >
            {item.name}
          </Link>
          {extra?.(item)}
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
  sheetId,
  figure = null,
  change,
  itemErrors,
}: {
  sheetId: string;
  modules: SheetModule[];
  fields: SheetField[];
  items: SheetItem[];
  context: ModuleContext;
  /** El retrato del personaje; sin él, una silueta. */
  figure?: ImageInfo | null;
  change: (id: string, patch: ItemChange) => void;
  itemErrors: Record<string, string>;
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
  const { canEdit } = context;
  const slotList = usage.map(({ key, label }) => ({ key, label }));
  const withErrors = items.filter((item) => itemErrors[item.id]);
  // Primero lo que ya lleva puesto sin espacio, después lo que por su nombre va en la misma zona, y el resto
  const candidates = (slot: (typeof usage)[number]) => {
    const rank = (item: SheetItem) =>
      loose.includes(item) ? 0 : itemZone(item) === zoneOf(slot.label) ? 1 : 2;
    return items
      .filter((item) => !slot.items.includes(item))
      .toSorted((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name, "es"));
  };
  const slotCard = (slot: (typeof usage)[number]) => {
    const error = context.errors[slot.fieldId];
    return (
      <div
        key={slot.fieldId}
        data-sheet-slot={slot.key}
        className={`${sheetTile} flex flex-col gap-0.5 px-3 py-2`}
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
          <ItemLinks
            items={slot.items}
            extra={(item) =>
              canEdit && (
                <button
                  type="button"
                  aria-label={t.takeOff(item.name)}
                  title={t.takeOff(item.name)}
                  onClick={() => change(item.id, { equipped: false })}
                  className="text-wiki-muted hover:text-wiki-text grid size-7 shrink-0 place-items-center pointer-coarse:size-11"
                >
                  <XIcon size={14} aria-hidden />
                </button>
              )
            }
          />
        ) : (
          <span className="text-wiki-muted text-sm">—</span>
        )}
        {canEdit && slot.used < slot.capacity && items.length > slot.items.length && (
          <select
            aria-label={t.putInSlot(slot.label)}
            value=""
            onChange={(event) => change(event.target.value, { slotKey: slot.key, equipped: true })}
            className="border-wiki-border bg-wiki-control rounded-wiki mt-1 h-9 w-full min-w-0 border px-2 text-sm pointer-coarse:h-11"
          >
            <option value="">{t.putHere}</option>
            {candidates(slot).map((item) => (
              <option key={item.id} value={item.id}>
                {item.name}
              </option>
            ))}
          </select>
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
        className={`${sheetCard} hover:border-wiki-glass-line-strong flex h-24 min-w-0 items-stretch gap-2.5 p-2 text-left`}
      >
        <span className="bg-wiki-control text-wiki-soft grid w-14 shrink-0 place-items-center rounded-xl pane-xl:w-[78px]">
          <Icon size={40} aria-hidden />
        </span>
        <span className="flex min-w-0 flex-1 flex-col gap-0.5 py-0.5">
          <span className="flex items-center gap-1.5 text-xs font-bold tracking-[.06em] uppercase">
            <span className="flex-1 truncate">{t.zones[zone]}</span>
            {worn.length > 0 && (
              <span className="text-wiki-muted text-xs tabular-nums">{worn.length}</span>
            )}
          </span>
          {worn.length === 0 ? (
            <span className="text-wiki-muted text-xs">{t.zoneFree}</span>
          ) : (
            <span className="text-wiki-soft flex min-w-0 flex-col text-xs leading-[1.35]">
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
  const wornCount = items.filter((item) => item.equipped).length;
  const half = Math.ceil(zones.length / 2);
  return (
    <FoldSection
      sheetId={sheetId}
      foldKey="inventory:equipped"
      title={t.gearLink}
      icon={<PersonArmsSpreadIcon size={20} aria-hidden />}
      count={wornCount > 0 ? t.gearCount(wornCount) : undefined}
    >
      {zones.length > 0 && (
        <div className="grid items-stretch gap-2.5 pane-md:grid-cols-[minmax(0,1fr)_minmax(104px,0.7fr)_minmax(0,1fr)]">
          <div className="flex flex-col gap-2.5">{zones.slice(0, half).map(zoneButton)}</div>
          <div
            aria-hidden
            className="border-wiki-glass-line bg-wiki-control text-wiki-muted relative hidden min-h-48 place-items-center overflow-hidden rounded-[14px] border pane-md:grid"
          >
            {figure ? (
              // URL firmada que caduca en 1 h: next/image no la puede guardar en caché
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={figure.url}
                alt=""
                className="absolute inset-0 size-full object-cover object-[center_15%]"
              />
            ) : (
              <PersonArmsSpreadIcon size={96} className="opacity-60" />
            )}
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
              className="wiki-float flex max-h-[85vh] w-[min(560px,100%)] flex-col gap-3 overflow-auto p-4"
            >
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-display text-wiki-title text-lg font-bold">
                  {t.zoneTitle(t.zones[openZone])}
                </h3>
                <button
                  type="button"
                  autoFocus
                  onClick={() => setOpenZone(null)}
                  className="btn btn-sm"
                >
                  {t.zoneClose}
                </button>
              </div>
              {withErrors.map((item) => (
                <p key={item.id} role="alert" className="text-wiki-danger text-sm">
                  {item.name}: {itemErrors[item.id]}
                </p>
              ))}
              <div className="grid gap-2.5 pane-md:grid-cols-2">
                {(byZone.get(openZone) ?? []).map(slotCard)}
              </div>
              {(looseIn.get(openZone)?.length ?? 0) > 0 && (
                <section aria-label={t.noSlot} className="flex flex-col gap-1">
                  <h4 className="text-wiki-muted text-xs font-semibold tracking-wide uppercase">
                    {t.noSlot}
                  </h4>
                  {canEdit && slotList.length > 0 && (
                    <p className="text-wiki-muted text-xs">{t.looseHint}</p>
                  )}
                  <ItemLinks
                    items={looseIn.get(openZone) ?? []}
                    extra={(item) =>
                      canEdit &&
                      slotList.length > 0 && (
                        <SlotSelect
                          item={item}
                          slots={slotList}
                          onChange={(slotKey) => change(item.id, { slotKey })}
                        />
                      )
                    }
                  />
                </section>
              )}
            </div>
          </div>,
          document.body,
        )}
    </FoldSection>
  );
}
