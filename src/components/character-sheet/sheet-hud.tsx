"use client";

import { SheetImagePicker, type SheetImagePickerData } from "./sheet-image-picker";
import { LockSimpleIcon } from "@/components/icons/lock-simple";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { es } from "@/i18n/es";
import { OBJECTS_MODULE } from "@/lib/sheets/definition";
import type { SheetItem } from "@/lib/sheets/inventory";
import {
  fieldDisplay,
  type SheetField,
  type SheetModule,
  type SheetView,
} from "@/lib/sheets/variables";
import type { ImageInfo } from "@/server/queries/assets";
import { ActiveEffectsZone } from "./effects/active-effects-zone";
import { CaretDownIcon } from "@/components/icons/caret-down";
import { CaretRightIcon } from "@/components/icons/caret-right";
import { EyeIcon } from "@/components/icons/eye";
import { SwordIcon } from "@/components/icons/sword";
import { PencilSimpleIcon } from "@/components/icons/pencil-simple";
import { UserCircleIcon } from "@/components/icons/user-circle";
import { SidebarSimpleIcon } from "@/components/icons/sidebar-simple";
import { capsuleButton, GmCapsule } from "@/components/shell/gm-capsule";
import { setViewAs } from "@/server/actions/view-as";
import { sheetCard } from "./look";
import { epithetOf, IdentityChips } from "./identity-chips";
import { Reminders } from "./reminders";
import { ResourceHistoryButton } from "./resource-history";
import { Portrait } from "./portrait";
import { useSheetLayout } from "./use-sheet-layout";
import { type ModuleContext, moduleSorter, SheetModuleView } from "./sheet-module";
import { SortItem, SortList } from "./sortable";
import { showSheetTab } from "./sheet-tabs";

// Lo que siempre está a la vista: identidad, recursos, estados y stats principales. En el celular,
// al hacer scroll, queda una barra fija con los recursos.

export function SheetHud({
  worldSlug,
  sheet,
  portrait,
  cover = null,
  imagePicker = null,
  modules,
  allModules = modules,
  fieldsOf,
  equipped,
  context,
  favorites,
  main,
  arranging,
  onArrange,
  compactHead = false,
  playthroughName = null,
}: {
  /** La partida del personaje, al lado del nombre. */
  playthroughName?: string | null;
  worldSlug: string;
  sheet: SheetView;
  portrait: ImageInfo | null;
  /** La imagen ancha de la cabecera; sin ella, un degradado con los colores del tema. */
  cover?: ImageInfo | null;
  /** Elegir retrato y portada entre las imágenes de la ficha; nulo si quien mira no puede. */
  imagePicker?: SheetImagePickerData | null;
  modules: SheetModule[];
  /** Todos, también los que el jugador sacó de su vista (para «Revelar»). */
  allModules?: SheetModule[];
  fieldsOf: (moduleId: string) => SheetField[];
  equipped: SheetItem[];
  context: ModuleContext;
  /** La zona «Habilidades favoritas» (nula si no hay módulo de habilidades). */
  favorites?: ReactNode;
  /** Lo que va al lado de la barra: las pestañas. */
  main: ReactNode;
  /** Se está acomodando la ficha («Editar»). */
  arranging: boolean;
  onArrange: (on: boolean) => void;
  /** Fuera del Resumen: portada fina, retrato chico y el nombre, sin datos ni subtítulo. */
  compactHead?: boolean;
}) {
  const layout = useSheetLayout(sheet.id);
  const fold = (key: string) => ({
    folded: layout.folded(key),
    onToggle: () => layout.toggleFold(key),
  });
  const end = useRef<HTMLDivElement>(null);
  const editingIdentity = arranging;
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
  const resources = vitals
    .flatMap((module) => fieldsOf(module.id))
    .filter((field) => field.kind === "resource");
  // Los estados y los efectos temporales van juntos, en una sola tarjeta
  const statusModule =
    vitals.find((module) => module.key === "estados") ??
    vitals.find((module) => {
      const own = fieldsOf(module.id);
      return own.length > 0 && own.every((field) => field.kind === "status");
    });
  const effectsZone = (
    <ActiveEffectsZone
      key="effects"
      worldSlug={worldSlug}
      sheetId={sheet.id}
      context={context}
      module={statusModule ?? null}
      fields={statusModule ? fieldsOf(statusModule.id) : []}
    />
  );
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

  // La columna acompaña al bajar. Si es más alta que el panel se detiene en su final, para que lo de abajo se alcance
  const side = useRef<HTMLElement>(null);
  useEffect(() => {
    const node = side.current;
    const scroller = node?.closest<HTMLElement>(".overflow-y-auto");
    if (!node || !scroller) return;
    const place = () =>
      node.style.setProperty(
        "--side-top",
        `${Math.min(12, scroller.clientHeight - node.offsetHeight - 12)}px`,
      );
    const observer = new ResizeObserver(place);
    observer.observe(node);
    observer.observe(scroller);
    return () => observer.disconnect();
  }, []);
  // En la cabecera chica del celular los botones van solo con su ícono
  const narrowText = compactHead ? "sr-only pane-md:not-sr-only" : "";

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

  // El GM tiene sus botones en la cápsula de abajo, como en las páginas; quien juega, «Editar» arriba
  const gmTools = context.isGm && context.canEdit;
  const editButton = context.canEdit ? (
    <button
      type="button"
      aria-pressed={arranging}
      title={es.sheets.hero.editHint}
      onClick={() => onArrange(!arranging)}
      className={gmTools ? capsuleButton : "btn aria-pressed:bg-wiki-selected"}
    >
      <PencilSimpleIcon size={18} aria-hidden />
      <span className={gmTools ? "" : narrowText}>
        {arranging ? es.sheets.hero.done : es.sheets.hero.edit}
      </span>
    </button>
  ) : null;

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
      <header
        data-testid="sheet-hero"
        data-compact={compactHead || undefined}
        className="relative flex flex-col"
      >
        {/* La portada llega hasta los bordes del panel (su margen: px-4 en el celular, px-6 en PC) */}
        <div
          aria-hidden
          className={`relative -mx-4 -mt-4 overflow-hidden md:-mx-6 md:mt-0 md:rounded-t-[var(--wiki-radius-panel)] ${
            compactHead ? "h-16" : "h-[130px] pane-md:h-[190px]"
          }`}
          style={{
            background:
              "radial-gradient(ellipse 60% 90% at 62% 0%, color-mix(in srgb, var(--wiki-accent) 26%, transparent), transparent 70%), radial-gradient(ellipse 50% 80% at 15% 10%, color-mix(in srgb, var(--wiki-link) 22%, transparent), transparent 70%), var(--wiki-control)",
            maskImage: "linear-gradient(180deg, #000 30%, transparent)",
          }}
        >
          {cover && (
            // URL firmada que caduca en 1 h: next/image no la puede guardar en caché
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={cover.url}
              alt=""
              className="absolute inset-0 size-full object-cover object-[center_40%]"
            />
          )}
        </div>
        {imagePicker && !compactHead && (
          <div className="absolute top-0 right-0 z-[3] md:top-3">
            <SheetImagePicker
              worldId={sheet.worldId}
              worldSlug={worldSlug}
              data={imagePicker}
              buttonClass="btn btn-sm bg-wiki-glass-strong"
            />
          </div>
        )}
        {/* Con un menú abierto (las opciones de un dato) va por encima de las pestañas, que quedan pegadas */}
        <div
          className={`relative flex has-[details[open]]:z-20 ${revealing ? "z-20" : "z-[2]"} ${
            compactHead
              ? "-mt-[34px] items-center gap-3.5"
              : "-mt-[70px] flex-col items-start gap-2.5 pane-md:-mt-14 pane-md:flex-row pane-md:items-end pane-md:gap-5"
          }`}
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
            compact={compactHead}
            canEdit={
              context.canEdit && (sheet.kind !== "character" || sheet.participationId !== null)
            }
          />
          <div className={`flex min-w-0 flex-1 flex-col ${compactHead ? "" : "pb-1"}`}>
            <p
              className={`text-wiki-muted flex flex-wrap items-center gap-1.5 text-[13.5px] ${compactHead ? "" : "mb-1"}`}
            >
              <UserCircleIcon size={18} aria-hidden />
              {sheet.kind === "character"
                ? es.sheets.hero.player
                : (sheet.mini?.templateName ?? es.sheets.hero.mini)}
              {playthroughName && (
                <span
                  title={es.sheets.hero.playthrough}
                  className="border-wiki-glass-line bg-wiki-control rounded-full border px-2 py-px text-xs font-semibold"
                >
                  {playthroughName}
                </span>
              )}
              {sheet.mini && (
                <span
                  data-testid="mini-subtitle"
                  className="border-wiki-glass-line bg-wiki-control rounded-full border px-2 py-px text-xs font-semibold"
                >
                  {sheet.kind === "model"
                    ? es.minis.hud.model
                    : sheet.mini.ownerCharacterName
                      ? es.minis.hud.of(sheet.mini.ownerCharacterName)
                      : es.minis.hud.loose}
                </span>
              )}
            </p>
            <h1
              className={`font-display text-wiki-title leading-[1.1] font-bold break-words ${
                compactHead ? "text-2xl pane-md:text-[28px]" : "text-[30px] pane-md:text-[34px]"
              }`}
            >
              {sheet.character.name}
            </h1>
            {epithet && !compactHead && (
              <p className="font-display text-wiki-soft mt-0.5 text-lg leading-snug italic">
                {epithet}
              </p>
            )}
            {identity && !compactHead && (
              <div className="mt-2.5">
                {editingIdentity ? (
                  <SheetModuleView
                    module={identity}
                    fields={fieldsOf(identity.id)}
                    context={context}
                    variant="chips"
                  />
                ) : (
                  <IdentityChips
                    module={identity}
                    fields={fieldsOf(identity.id)}
                    context={context}
                    playerName={sheet.kind === "character" ? sheet.character.playerName : null}
                  />
                )}
              </div>
            )}
          </div>
          <div
            className={`flex shrink-0 gap-1.5 ${compactHead ? "self-center" : "self-end pane-md:pb-1.5"}`}
          >
            {!gmTools && editButton}
          </div>
        </div>
      </header>
      <div className="grid items-start gap-3.5 pane-lg:grid-cols-[auto_minmax(0,1fr)] pane-lg:gap-4">
        <aside
          ref={side}
          data-testid="sheet-hud"
          aria-label={es.sheets.layout.now}
          className={`flex min-w-0 flex-col gap-2.5 ${layout.sideCollapsed ? "" : "pane-lg:w-[272px]"} pane-lg:sticky pane-lg:top-[var(--side-top,12px)]`}
        >
          <div ref={end} aria-hidden className="h-px" />
          {layout.sideCollapsed ? (
            <nav
              aria-label={es.sheets.layout.collapsedBar}
              className={`${sheetCard} flex flex-wrap items-center gap-1 p-1.5 pane-lg:w-14 pane-lg:flex-col`}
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
                    className="hover:bg-wiki-hover flex min-h-11 flex-col items-center justify-center rounded-[10px] px-1 text-xs font-bold tabular-nums"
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
                className={`${sheetCard} flex min-h-11 flex-wrap items-center gap-x-3 gap-y-0.5 px-3 py-2 text-left text-sm pane-lg:hidden`}
              >
                <span className="t-label">{es.sheets.layout.now}</span>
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
              <div className="hidden h-8 items-center justify-between pane-lg:flex">
                <span className="t-label px-0.5">{es.sheets.layout.now}</span>
                {sideToggle}
              </div>
              <div className={`${nowOpen ? "flex" : "hidden"} flex-col gap-2.5 pane-lg:flex`}>
                <SortList
                  kind="module"
                  ids={vitals.map((module) => module.id)}
                  onOrder={moduleSorter(context)}
                  className="flex flex-col gap-2.5 empty:hidden"
                >
                  {vitals.map((module) => (
                    <SortItem key={module.id} id={module.id} className="empty:hidden">
                      {module === statusModule ? effectsZone : moduleView(module)}
                    </SortItem>
                  ))}
                </SortList>
                {!statusModule && effectsZone}
                {/* Quién sumó o restó cuánto: del dueño de la ficha y del GM, nunca de un compañero */}
                {resources.length > 0 && sheet.viewer !== "mate" && (
                  <ResourceHistoryButton worldSlug={worldSlug} sheetId={sheet.id} />
                )}
                {favorites}
                {sheet.kind === "character" && (
                  <Reminders
                    worldSlug={worldSlug}
                    sheetId={sheet.id}
                    canEdit={context.canEdit}
                    starred={context.arrangement?.data.starredReminders}
                    onStarred={
                      context.arrangement && context.canEdit
                        ? (starredReminders) =>
                            context.arrangement?.change((current) => ({
                              ...current,
                              starredReminders,
                            }))
                        : null
                    }
                    {...fold("side:reminders")}
                  />
                )}
                {equipped.length > 0 && (
                  <button
                    type="button"
                    onClick={() => showSheetTab(sheet.id, "inventario")}
                    className={`${sheetCard} hover:border-wiki-glass-line-strong flex min-h-11 items-center gap-2 px-3.5 text-[13.5px]`}
                  >
                    <SwordIcon size={16} aria-hidden />
                    <span className="flex-1 text-left font-bold">{es.inventory.gearLink}</span>
                    <span className="text-wiki-muted text-xs font-semibold">
                      {es.inventory.gearCount(equipped.length)}
                    </span>
                    <CaretRightIcon size={14} aria-hidden className="text-wiki-muted" />
                  </button>
                )}
              </div>
            </>
          )}
        </aside>
        <div className="flex min-w-0 flex-col gap-2">{main}</div>
      </div>
      {gmTools && (
        <GmCapsule label={es.sheets.hero.capsule}>
          {editButton}
          <span className="relative">
            <button
              type="button"
              aria-expanded={revealing}
              onClick={() => setRevealing(!revealing)}
              title={es.sheets.hero.revealTitle}
              className={capsuleButton}
            >
              <EyeIcon size={16} aria-hidden />
              <span className="sr-only pane-sm:not-sr-only">{es.sheets.hero.reveal}</span>
            </button>
            {revealing && (
              <div
                role="dialog"
                aria-label={es.sheets.hero.revealTitle}
                className="wiki-float absolute bottom-full left-0 z-30 mb-3 max-h-[60vh] overflow-y-auto flex w-64 flex-col gap-1 p-3"
              >
                <p className="text-wiki-muted mb-1 text-xs">{es.sheets.hero.revealHint}</p>
                {allModules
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
          {sheet.kind === "character" && sheet.participationId && (
            <form action={setViewAs}>
              <input type="hidden" name="worldId" value={sheet.worldId} />
              <input type="hidden" name="participationId" value={sheet.participationId} />
              <button type="submit" title={es.sheets.hero.asPlayerHint} className={capsuleButton}>
                <UserCircleIcon size={16} aria-hidden />
                <span className="sr-only pane-sm:not-sr-only">{es.sheets.hero.asPlayer}</span>
              </button>
            </form>
          )}
        </GmCapsule>
      )}
    </>
  );
}
