"use client";

import { SheetImagePicker, type SheetImagePickerData } from "./sheet-image-picker";
import { LockSimpleIcon } from "@/components/icons/lock-simple";
import Link from "next/link";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { es } from "@/i18n/es";
import { OBJECTS_MODULE } from "@/lib/sheets/definition";
import { openItemHref, type SheetItem } from "@/lib/sheets/inventory";
import {
  fieldDisplay,
  type SheetField,
  type SheetModule,
  type SheetView,
} from "@/lib/sheets/variables";
import type { ImageInfo } from "@/server/queries/assets";
import { ActiveEffectsZone } from "./effects/active-effects-zone";
import { CaretDownIcon } from "@/components/icons/caret-down";
import { DiceFiveIcon } from "@/components/icons/dice-five";
import { EyeIcon } from "@/components/icons/eye";
import { SwordIcon } from "@/components/icons/sword";
import { PencilSimpleIcon } from "@/components/icons/pencil-simple";
import { UserCircleIcon } from "@/components/icons/user-circle";
import { SidebarSimpleIcon } from "@/components/icons/sidebar-simple";
import { FoldCard } from "./fold-card";
import { epithetOf, IdentityChips } from "./identity-chips";
import { EquipmentEffects } from "./inventory/equipment-effects";
import { Reminders } from "./reminders";
import { Portrait } from "./portrait";
import { useSheetLayout } from "./use-sheet-layout";
import { type ModuleContext, SheetModuleView } from "./sheet-module";
import { showSheetTab } from "./sheet-tabs";

// Lo que siempre está a la vista: identidad, recursos, estados y stats principales. En el celular,
// al hacer scroll, queda una barra fija con los recursos.

const MAX_ACTIVE_GEAR = 8;

const heroButton =
  "bg-wiki-panel text-wiki-text hover:bg-wiki-hover rounded-wiki inline-flex h-[34px] items-center gap-[7px] px-3 text-[13.5px] font-semibold whitespace-nowrap";

/** Lo que el personaje lleva puesto: tocar uno abre su panel. */
function ActiveGear({
  sheetId,
  items,
  bare = false,
}: {
  sheetId: string;
  items: SheetItem[];
  /** Sin título propio: lo pone la tarjeta que la contiene. */
  bare?: boolean;
}) {
  if (items.length === 0) return null;
  const hidden = items.length - MAX_ACTIVE_GEAR;
  const chip = "border-wiki-border hover:bg-wiki-hover rounded-full border px-2 py-0.5 text-xs";
  return (
    <section aria-label={es.inventory.activeGear} className="flex flex-col gap-1">
      {!bare && (
        <h3 className="text-wiki-muted border-wiki-border border-b pb-0.5 text-xs font-semibold tracking-wide uppercase">
          {es.inventory.activeGear}
        </h3>
      )}
      <ul className="flex flex-wrap gap-1">
        {items.slice(0, MAX_ACTIVE_GEAR).map((item) => (
          <li key={item.id}>
            <Link href={openItemHref(item.id)} scroll={false} className={`${chip} block`}>
              {item.name}
            </Link>
          </li>
        ))}
        {hidden > 0 && (
          <li>
            <button
              type="button"
              aria-label={es.inventory.moreGearLabel(hidden)}
              onClick={() => showSheetTab(sheetId, "inventario")}
              className={chip}
            >
              {es.inventory.moreGear(hidden)}
            </button>
          </li>
        )}
      </ul>
    </section>
  );
}

export function SheetHud({
  worldSlug,
  sheet,
  portrait,
  cover = null,
  imagePicker = null,
  modules,
  fieldsOf,
  equipped,
  context,
  favorites,
  main,
}: {
  worldSlug: string;
  sheet: SheetView;
  portrait: ImageInfo | null;
  /** La imagen ancha de la cabecera; sin ella, un degradado con los colores del tema. */
  cover?: ImageInfo | null;
  /** Elegir retrato y portada entre las imágenes de la ficha; nulo si quien mira no puede. */
  imagePicker?: SheetImagePickerData | null;
  modules: SheetModule[];
  fieldsOf: (moduleId: string) => SheetField[];
  equipped: SheetItem[];
  context: ModuleContext;
  /** La zona «Habilidades favoritas» (nula si no hay módulo de habilidades). */
  favorites?: ReactNode;
  /** Lo que va al lado de la barra: las pestañas. */
  main: ReactNode;
}) {
  const layout = useSheetLayout(sheet.id);
  const fold = (key: string) => ({
    folded: layout.folded(key),
    onToggle: () => layout.toggleFold(key),
  });
  const end = useRef<HTMLDivElement>(null);
  const [editingIdentity, setEditingIdentity] = useState(false);
  const [revealing, setRevealing] = useState(false);
  // En el celular, lo de ahora va plegado en una barra: se abre al tocarla
  const [nowOpen, setNowOpen] = useState(false);
  const [compact, setCompact] = useState(false);
  useEffect(() => {
    if (!end.current) return;
    const observer = new IntersectionObserver(([entry]) =>
      setCompact(entry ? !entry.isIntersecting && entry.boundingClientRect.top < 0 : false),
    );
    observer.observe(end.current);
    return () => observer.disconnect();
  }, []);

  const inHud = modules.filter(
    (module) => (module.group === "hud" || module.hud) && module.key !== OBJECTS_MODULE,
  );
  const identity = inHud.find((module) => module.key === "identidad");
  const epithet = identity ? epithetOf(fieldsOf(identity.id)) : "";
  const rest = inHud.filter((module) => module !== identity);
  const vitals = rest.filter((module) => module.group === "hud");
  const stats = rest.filter((module) => module.group !== "hud");
  const resources = vitals
    .flatMap((module) => fieldsOf(module.id))
    .filter((field) => field.kind === "resource");
  const moduleView = (module: SheetModule) => (
    <SheetModuleView
      key={module.id}
      module={module}
      fields={fieldsOf(module.id)}
      context={context}
      allowAdd={!fieldsOf(module.id).some((field) => field.kind === "slot")}
      foldIn={sheet.id}
    />
  );

  const sideToggle = (
    <button
      type="button"
      onClick={layout.toggleSide}
      aria-label={
        layout.sideCollapsed ? es.sheets.layout.expandSide : es.sheets.layout.collapseSide
      }
      title={layout.sideCollapsed ? es.sheets.layout.expandSide : es.sheets.layout.collapseSide}
      aria-expanded={!layout.sideCollapsed}
      className="text-wiki-muted hover:bg-wiki-hover hover:text-wiki-text rounded-wiki p-1.5"
    >
      <SidebarSimpleIcon size={16} aria-hidden />
    </button>
  );

  return (
    <>
      {compact && resources.length > 0 && (
        <div
          data-testid="sheet-compact-bar"
          className="border-wiki-border bg-wiki-canvas sticky top-0 z-30 flex flex-wrap gap-x-3 gap-y-0.5 border-b px-2 py-1 text-sm pane-md:hidden"
        >
          <span className="font-semibold">{sheet.character.name}</span>
          {resources.map((field) => {
            const display = fieldDisplay(field, context.variables);
            return (
              <span key={field.id} className="tabular-nums">
                {field.label}:{" "}
                {display.kind === "value" ? (
                  display.text
                ) : (
                  <LockSimpleIcon
                    size={12}
                    aria-label={es.sheets.locked}
                    className="inline align-[-1px]"
                  />
                )}
              </span>
            );
          })}
        </div>
      )}
      <header data-testid="sheet-hero" className="flex flex-col">
        <div
          aria-hidden
          className="relative h-[150px] overflow-hidden rounded-t-[var(--wiki-radius-panel)] pane-md:h-[230px]"
          style={{
            background:
              "radial-gradient(ellipse 60% 90% at 62% 0%, color-mix(in srgb, var(--wiki-accent) 26%, transparent), transparent 70%), radial-gradient(ellipse 50% 80% at 15% 10%, color-mix(in srgb, var(--wiki-link) 22%, transparent), transparent 70%), linear-gradient(180deg, var(--wiki-selected), var(--wiki-canvas))",
          }}
        >
          {cover && (
            // URL firmada que caduca en 1 h: next/image no la puede guardar en caché
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={cover.url}
              alt=""
              className="absolute inset-0 size-full object-cover object-[center_35%]"
            />
          )}
          <div className="to-wiki-bg absolute inset-0 bg-gradient-to-b from-transparent from-40% via-[color-mix(in_srgb,var(--wiki-bg)_80%,transparent)] via-85%" />
        </div>
        <div
          className={`relative ${revealing ? "z-20" : "z-[2]"} -mt-20 flex flex-col items-start gap-3 px-4 pane-md:-mt-[120px] pane-md:flex-row pane-md:items-end pane-md:gap-6 pane-md:px-7`}
        >
          <Portrait
            worldId={sheet.worldId}
            worldSlug={worldSlug}
            target={
              sheet.kind === "character"
                ? { kind: "character", participationId: sheet.participationId ?? "" }
                : { kind: "mini", sheetId: sheet.id }
            }
            name={sheet.character.name}
            image={portrait}
            canEdit={
              context.canEdit && (sheet.kind !== "character" || sheet.participationId !== null)
            }
          />
          <div className="flex min-w-0 flex-1 flex-col pb-1">
            <p className="text-wiki-muted mb-1 flex items-center gap-2 text-[13.5px]">
              <UserCircleIcon size={18} aria-hidden />
              {sheet.kind === "character"
                ? es.sheets.hero.player
                : (sheet.mini?.templateName ?? es.sheets.hero.mini)}
              {sheet.mini && (
                <span
                  data-testid="mini-subtitle"
                  className="border-wiki-border rounded-full border px-2 py-px text-xs"
                >
                  {sheet.kind === "model"
                    ? es.minis.hud.model
                    : sheet.mini.ownerCharacterName
                      ? es.minis.hud.of(sheet.mini.ownerCharacterName)
                      : es.minis.hud.loose}
                </span>
              )}
            </p>
            <h1 className="font-display text-wiki-title text-[30px] leading-[1.05] font-bold break-words pane-md:text-[38px]">
              {sheet.character.name}
            </h1>
            {epithet && (
              <p className="font-display text-wiki-link mt-1.5 text-lg italic">{epithet}</p>
            )}
            <div className="mt-3">
              {identity &&
                (editingIdentity ? (
                  <SheetModuleView
                    module={identity}
                    fields={fieldsOf(identity.id)}
                    context={context}
                    variant="chips"
                  />
                ) : (
                  <IdentityChips
                    fields={fieldsOf(identity.id)}
                    context={context}
                    playerName={sheet.kind === "character" ? sheet.character.playerName : null}
                  />
                ))}
            </div>
          </div>
          <div className="flex gap-1.5 pb-1.5">
            <button
              type="button"
              data-dice-formula="1d20"
              data-dice-label={es.sheets.hero.rollLabel}
              title={es.sheets.rollHint}
              className={`${heroButton} hidden pane-md:inline-flex`}
            >
              <DiceFiveIcon size={18} aria-hidden />
              {es.sheets.hero.roll}
            </button>
            {context.isGm && context.canEdit && (
              <span className="relative">
                <button
                  type="button"
                  aria-expanded={revealing}
                  onClick={() => setRevealing(!revealing)}
                  className={`${heroButton} text-wiki-accent aria-expanded:bg-wiki-selected`}
                >
                  <EyeIcon size={18} aria-hidden />
                  {es.sheets.hero.reveal}
                </button>
                {revealing && (
                  <div
                    role="dialog"
                    aria-label={es.sheets.hero.revealTitle}
                    className="bg-wiki-canvas border-wiki-border rounded-wiki absolute top-full right-0 z-30 mt-1.5 flex w-64 flex-col gap-1 border p-3 shadow-xl"
                  >
                    <p className="text-wiki-muted mb-1 text-xs">{es.sheets.hero.revealHint}</p>
                    {modules
                      .filter((module) => module.key !== "identidad")
                      .map((module) => (
                        <label
                          key={module.id}
                          className="hover:bg-wiki-hover rounded-wiki flex items-center gap-2 px-1.5 py-1 text-sm"
                        >
                          <input
                            type="checkbox"
                            checked={module.isPublic}
                            onChange={(event) => context.onPublic(module.id, event.target.checked)}
                          />
                          {module.label}
                        </label>
                      ))}
                  </div>
                )}
              </span>
            )}
            {imagePicker && (
              <SheetImagePicker worldSlug={worldSlug} data={imagePicker} buttonClass={heroButton} />
            )}
            {context.canEdit && identity && (
              <button
                type="button"
                aria-pressed={editingIdentity}
                title={es.sheets.hero.editHint}
                onClick={() => setEditingIdentity(!editingIdentity)}
                className={`${heroButton} aria-pressed:bg-wiki-selected`}
              >
                <PencilSimpleIcon size={18} aria-hidden />
                {editingIdentity ? es.sheets.hero.done : es.sheets.hero.edit}
              </button>
            )}
          </div>
        </div>
      </header>
      <div className="mt-2 grid items-start gap-3.5 pane-lg:mt-4 pane-lg:grid-cols-[auto_minmax(0,1fr)] pane-lg:gap-5">
        <aside
          data-testid="sheet-hud"
          aria-label={es.sheets.layout.now}
          className={`flex min-w-0 flex-col gap-2.5 ${layout.sideCollapsed ? "" : "pane-lg:w-[300px]"}`}
        >
          <div ref={end} aria-hidden className="h-px" />
          {layout.sideCollapsed ? (
            <nav
              aria-label={es.sheets.layout.collapsedBar}
              className="border-wiki-border bg-wiki-canvas rounded-wiki flex flex-wrap items-center gap-2 border p-1.5 pane-lg:w-16 pane-lg:flex-col"
            >
              {sideToggle}
              {resources.map((field) => {
                const display = fieldDisplay(field, context.variables);
                return (
                  <button
                    key={field.id}
                    type="button"
                    onClick={layout.toggleSide}
                    title={field.label}
                    className="hover:bg-wiki-hover rounded-wiki flex flex-col items-center px-1.5 text-xs tabular-nums"
                  >
                    <span className="text-wiki-muted max-w-12 truncate">{field.label}</span>
                    {display.kind === "value" ? (
                      display.text
                    ) : (
                      <LockSimpleIcon size={12} aria-label={es.sheets.locked} />
                    )}
                  </button>
                );
              })}
            </nav>
          ) : (
            <>
              <button
                type="button"
                aria-expanded={nowOpen}
                title={nowOpen ? es.sheets.hero.hideNow : es.sheets.hero.showNow}
                onClick={() => setNowOpen(!nowOpen)}
                className="bg-wiki-canvas flex items-center gap-3 rounded-[var(--wiki-radius-panel)] px-3 py-2 text-sm pane-lg:hidden"
              >
                <span className="text-wiki-muted text-[11px] font-bold tracking-[.09em] uppercase">
                  {es.sheets.layout.now}
                </span>
                {resources.map((field) => {
                  const display = fieldDisplay(field, context.variables);
                  return (
                    <span key={field.id} className="font-semibold tabular-nums">
                      {field.label} {display.kind === "value" ? display.text : ""}
                    </span>
                  );
                })}
                <CaretDownIcon
                  size={16}
                  aria-hidden
                  className={`text-wiki-muted ml-auto transition-transform ${nowOpen ? "rotate-180" : ""}`}
                />
              </button>
              <div className="hidden items-center justify-between pane-lg:flex">
                <span className="text-wiki-muted px-0.5 text-[11px] font-bold tracking-[.09em] uppercase">
                  {es.sheets.layout.now}
                </span>
                {sideToggle}
              </div>
              <div className={`${nowOpen ? "flex" : "hidden"} flex-col gap-2.5 pane-lg:flex`}>
                {vitals.map(moduleView)}
                {stats.map((module) => (
                  <SheetModuleView
                    key={module.id}
                    module={module}
                    fields={fieldsOf(module.id)}
                    context={context}
                    foldIn={sheet.id}
                    variant="tiles"
                    narrow
                  />
                ))}
                {equipped.length > 0 && (
                  <FoldCard
                    title={es.inventory.readyToFight}
                    icon={<SwordIcon size={16} aria-hidden />}
                    {...fold("side:gear")}
                  >
                    <ActiveGear sheetId={sheet.id} items={equipped} bare />
                    <EquipmentEffects items={equipped} context={context} />
                  </FoldCard>
                )}
                {sheet.kind === "character" && (
                  <Reminders
                    worldSlug={worldSlug}
                    sheetId={sheet.id}
                    canEdit={context.canEdit}
                    {...fold("side:reminders")}
                  />
                )}
                {favorites}
                <ActiveEffectsZone worldSlug={worldSlug} sheetId={sheet.id} context={context} />
              </div>
            </>
          )}
        </aside>
        <div className="flex min-w-0 flex-col gap-2">{main}</div>
      </div>
    </>
  );
}
