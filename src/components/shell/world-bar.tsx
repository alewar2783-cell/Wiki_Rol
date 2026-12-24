"use client";

import Link from "next/link";
import { type DragEvent, type ReactNode, useState } from "react";
import { DownloadSimpleIcon } from "@/components/icons/download-simple";
import { BookOpenTextIcon } from "@/components/icons/book-open-text";
import { BookOpenTextFillIcon } from "@/components/icons/book-open-text-fill";
import { CaretDownIcon } from "@/components/icons/caret-down";
import { CastleTurretIcon } from "@/components/icons/castle-turret";
import { CastleTurretFillIcon } from "@/components/icons/castle-turret-fill";
import { ChatTeardropTextIcon } from "@/components/icons/chat-teardrop-text";
import { ChatTeardropTextFillIcon } from "@/components/icons/chat-teardrop-text-fill";
import { EyeIcon } from "@/components/icons/eye";
import { HouseSimpleIcon } from "@/components/icons/house-simple";
import { HouseSimpleFillIcon } from "@/components/icons/house-simple-fill";
import type { IconComponent } from "@/components/icons/icon";
import { MagnifyingGlassIcon } from "@/components/icons/magnifying-glass";
import { MapTrifoldIcon } from "@/components/icons/map-trifold";
import { MapTrifoldFillIcon } from "@/components/icons/map-trifold-fill";
import { PlusIcon } from "@/components/icons/plus";
import { SignOutIcon } from "@/components/icons/sign-out";
import { SquaresFourIcon } from "@/components/icons/squares-four";
import { UsersThreeIcon } from "@/components/icons/users-three";
import { UsersThreeFillIcon } from "@/components/icons/users-three-fill";
import { XIcon } from "@/components/icons/x";
import { useSignOut } from "@/components/auth/use-sign-out";
import { NotificationBell } from "@/components/notifications/notification-bell";
import { AvatarUploader } from "@/components/profile/avatar-uploader";
import { AppearanceControls } from "@/components/profile/appearance";
import { ThemePrefs } from "@/components/profile/theme-prefs";
import { CardThumb, KIND_ICONS } from "@/components/panels/card-icon";
import { CardPicker } from "@/components/panels/card-picker";
import { useWorkspace } from "@/components/panels/workspace";
import { openSearch } from "@/components/search/search-dialog";
import { es } from "@/i18n/es";
import { OFFLINE_MENU } from "@/i18n/offline-menu";
import type { SectionId } from "@/lib/panels/cards";
import { cardFromDrag, dragsCard, startCardDrag } from "@/lib/panels/drag";
import { samePanel } from "@/lib/panels/routes";
import { moveItem } from "@/lib/panels/workspace";
import { Avatar } from "./avatar";
import { IconButton, Menu, MenuLabel, MenuOption, MenuSeparator } from "./ui";

export type WorldBarProps = {
  /** Debajo del nombre del mundo: la partida en curso, o con quién se juega. */
  context: string;
  /** La imagen del mundo (la de fondo de su tema), o nulo: va la inicial. */
  imageUrl: string | null;
  worlds: { slug: string; name: string }[];
  /** Los selectores de partida, participación y «Ver como», y el interruptor del tema. */
  switchers: ReactNode;
  /** El GM administra el mundo (no mientras «ve como»). */
  admin: boolean;
  /** El selector de «Ver como» (solo el GM), y si ahora está mirando como alguien. */
  viewAs: ReactNode;
  viewAsActive: boolean;
  profile: {
    id: string;
    name: string;
    avatarUrl: string | null;
    email: string | null;
    /** Apariencia: ver el tema de cada mundo y, si no, cuál usar (nulo: el estándar). */
    useWorldThemes: boolean;
    personalTheme: string | null;
  };
};

/** Los apartados: el actual va con el ícono relleno. */
export function sectionIcon(id: SectionId, isCurrent: boolean): IconComponent {
  switch (id) {
    case "wiki":
      return isCurrent ? BookOpenTextFillIcon : BookOpenTextIcon;
    case "people":
      return isCurrent ? UsersThreeFillIcon : UsersThreeIcon;
    case "world":
      return isCurrent ? MapTrifoldFillIcon : MapTrifoldIcon;
    case "dungeons":
      return isCurrent ? CastleTurretFillIcon : CastleTurretIcon;
    case "requests":
      return isCurrent ? ChatTeardropTextFillIcon : ChatTeardropTextIcon;
  }
}

/** La barra de arriba (en PC y tableta). */
export function WorldBar({
  context,
  imageUrl,
  worlds,
  switchers,
  admin,
  viewAs,
  viewAsActive,
  profile,
}: WorldBarProps) {
  const { worldSlug, worldName, sections, section, setSection, isHome, state, goHome } =
    useWorkspace();
  const { card, cards, open } = useWorkspace();
  // Sin nada abierto (el centro vacío) la dirección es la del inicio, pero lo que se ve es el apartado
  const atHome = isHome && !state.empty;
  const settings = admin ? cards.find((one) => one.kind === "settings") : undefined;
  const nameLabel = settings
    ? es.panels.openWorldSettings(worldName)
    : es.panels.openWorldHome(worldName);
  return (
    <header className="relative z-30 hidden h-12 shrink-0 items-center gap-1.5 px-2 md:flex">
      {/* El nombre abre los ajustes (o el inicio, si no los administra); la flechita, el cambio de mundo o de partida */}
      <div className={`${tabBox} border-wiki-glass-line shrink-0 pr-[3px]`}>
        <button
          type="button"
          onClick={() => (settings ? open(settings.href) : goHome())}
          aria-label={nameLabel}
          title={`${nameLabel} · ${context}`}
          className="hover:bg-wiki-hover text-wiki-text flex h-full max-w-52 min-w-0 items-center gap-2 rounded-l-[9px] pr-2 pl-1.5 text-left text-[13.5px] font-bold"
        >
          <WorldMark name={worldName} imageUrl={imageUrl} />
          <span className="min-w-0 truncate max-[66rem]:hidden">{worldName}</span>
        </button>
        <Menu
          label={es.panels.context}
          keepOpen
          width="w-[min(46rem,calc(100vw-2rem))]"
          triggerClass="text-wiki-muted hover:bg-wiki-hover hover:text-wiki-text aria-expanded:bg-wiki-hover aria-expanded:text-wiki-text grid size-[26px] place-items-center rounded-[7px]"
          trigger={<CaretDownIcon size={14} />}
        >
          <ContextOptions switchers={switchers} admin={admin} />
        </Menu>
      </div>

      <button
        type="button"
        aria-label={es.panels.worldHome}
        title={es.panels.worldHome}
        aria-current={atHome ? "true" : undefined}
        onClick={goHome}
        className={`${tabBox} ${tabLook} w-[34px] shrink-0 justify-center`}
      >
        {atHome ? <HouseSimpleFillIcon size={16} /> : <HouseSimpleIcon size={16} />}
      </button>

      <nav aria-label={es.panels.sectionsLabel} className="flex shrink-0 gap-1.5">
        {sections.map((one) => {
          const current = one.id === section && !state.currentTab && !atHome;
          const Icon = sectionIcon(one.id, current);
          // Arrastrar un apartado al centro abre lo último que tenía: dos apartados a la vez
          const last = state.bySection[one.id]?.main ?? null;
          const dragHref = last && card(last) ? last : null;
          return (
            <button
              key={one.id}
              type="button"
              aria-current={current ? "true" : undefined}
              title={one.title}
              draggable={dragHref !== null}
              onDragStart={(event) => dragHref && startCardDrag(event, dragHref)}
              onClick={() => setSection(one.id)}
              className={`${tabBox} ${tabLook} gap-2 pr-3 pl-2 text-[13.5px] font-bold whitespace-nowrap`}
            >
              <Icon size={16} className="shrink-0" />
              <span className="max-[77.5rem]:sr-only">{one.title}</span>
              <Count value={one.count} />
            </button>
          );
        })}
      </nav>

      <Tabs />

      <button
        type="button"
        onClick={openSearch}
        aria-label={es.shell.searchPlaceholder}
        title={es.shell.searchPlaceholder}
        className={`${tabBox} border-wiki-glass-line hover:border-wiki-glass-line-strong text-wiki-muted hover:text-wiki-text shrink-0 gap-2 px-2.5 text-[13.5px] min-[85rem]:w-[190px]`}
      >
        <MagnifyingGlassIcon size={18} />
        <span className="hidden flex-1 text-left min-[85rem]:inline">{es.panels.filter}</span>
        <kbd className="hidden font-sans text-[12.5px] min-[85rem]:inline">
          {es.shell.searchShortcut}
        </kbd>
      </button>
      {viewAs && (
        <Menu
          label={es.viewAs.menu}
          align="right"
          keepOpen
          width="w-72"
          triggerClass="text-wiki-muted hover:bg-wiki-hover hover:text-wiki-text aria-expanded:bg-wiki-hover rounded-wiki grid size-9 shrink-0 place-items-center"
          trigger={
            <EyeIcon
              size={18}
              className={viewAsActive ? "text-wiki-accent" : "text-[var(--vis-gm)]"}
            />
          }
        >
          <div className="flex flex-col gap-2.5 px-2.5 py-2">{viewAs}</div>
        </Menu>
      )}
      <NotificationBell worldSlug={worldSlug} />
      <Menu
        label={es.shell.account}
        align="right"
        keepOpen
        width="w-80"
        triggerClass="hover:bg-wiki-hover aria-expanded:bg-wiki-hover rounded-full grid size-9 shrink-0 place-items-center"
        trigger={<Avatar profile={profile} size={30} />}
      >
        <ProfileOptions worlds={worlds} profile={profile} />
      </Menu>
    </header>
  );
}

/** La caja de una pestaña de la barra (mockup v3: 34 px, vidrio con borde fino) y su aspecto según esté elegida o no. */
const tabBox = "bg-wiki-glass flex h-[34px] items-center rounded-[10px] border";
const tabLook =
  "text-wiki-soft border-wiki-glass-line [&>svg]:text-wiki-muted hover:bg-wiki-hover hover:text-wiki-text aria-[current]:bg-wiki-selected aria-[current]:border-wiki-glass-line-strong aria-[current]:text-wiki-text aria-[current]:[&>svg]:text-wiki-accent";

export const Count = ({ value }: { value: number | undefined }) =>
  value ? (
    <span
      aria-label={es.panels.pendingCount(value)}
      className="text-wiki-accent font-sans text-[12.5px] font-semibold tabular-nums"
    >
      {value}
    </span>
  ) : null;

const WorldMark = ({ name, imageUrl = null }: { name: string; imageUrl?: string | null }) => (
  <span
    aria-hidden
    className="bg-wiki-selected text-wiki-text grid size-6 shrink-0 place-items-center rounded-md bg-cover bg-center text-sm font-bold uppercase"
    style={imageUrl ? { backgroundImage: `url("${imageUrl}")` } : undefined}
  >
    {imageUrl ? null : name.slice(0, 1)}
  </span>
);

/** Cambiar de mundo, de partida, de personaje o de aspecto. */
export function ContextOptions({ switchers, admin }: { switchers: ReactNode; admin: boolean }) {
  const { goHome } = useWorkspace();
  return (
    <>
      <div className="flex flex-col gap-2.5 px-1.5 py-1 empty:hidden">{switchers}</div>
      <MenuSeparator />
      <div data-menu-close className="contents">
        <MenuOption icon={HouseSimpleIcon} onClick={goHome}>
          {es.panels.goWorldHome}
        </MenuOption>
        {admin && (
          <>
            <MenuSeparator />
            <MenuLabel>{es.panels.worldSettings}</MenuLabel>
            <AdminOptions />
          </>
        )}
      </div>
    </>
  );
}

// Fichas está en Personajes y Calendarios en Mundo: acá queda solo lo que administra el mundo
const ADMIN = ["settings", "trash", "audit"] as const;

/** Lo que el GM administra: son las mismas tarjetas que manda el servidor. */
export function AdminOptions() {
  const { cards, open } = useWorkspace();
  return ADMIN.map((kind) => {
    const card = cards.find((one) => one.kind === kind);
    return (
      card && (
        <MenuOption key={kind} icon={KIND_ICONS[kind]} onClick={() => open(card.href)}>
          {card.title}
        </MenuOption>
      )
    );
  });
}

/** El perfil: quién sos, tus mundos y personajes, cómo ves la app y salir. */
export function ProfileOptions({
  worlds,
  profile,
}: {
  worlds: WorldBarProps["worlds"];
  profile: WorldBarProps["profile"];
}) {
  const { pending, run } = useSignOut(profile.id);
  const { sections, isGm, open } = useWorkspace();
  const characters = isGm
    ? []
    : (sections
        .find((one) => one.id === "people")
        ?.groups.flatMap((group) => group.cards)
        .filter((card) => card.kind === "sheet") ?? []);
  return (
    <>
      <div className="flex items-center gap-3 px-2.5 py-2">
        <Avatar profile={profile} size={48} />
        <div className="min-w-0 flex-1">
          <p className="font-display truncate text-lg font-bold">{profile.name}</p>
          {profile.email && (
            <p className="text-wiki-muted truncate text-[12.5px]">{profile.email}</p>
          )}
          <AvatarUploader />
        </div>
      </div>
      <MenuSeparator />
      <MenuLabel>{es.profile.myWorlds}</MenuLabel>
      {worlds.map((world) => (
        <Link
          key={world.slug}
          href={`/w/${world.slug}`}
          className="hover:bg-wiki-hover flex min-h-11 items-center gap-2.5 rounded px-1.5 md:min-h-9"
        >
          <WorldMark name={world.name} />
          <span className="min-w-0 truncate">{world.name}</span>
        </Link>
      ))}
      {characters.length > 0 && (
        <>
          <MenuLabel>{es.profile.myCharacters}</MenuLabel>
          {characters.map((card) => (
            <MenuOption key={card.href} icon={KIND_ICONS.sheet} onClick={() => open(card.href)}>
              {card.title}
            </MenuOption>
          ))}
        </>
      )}
      <MenuSeparator />
      <MenuLabel>{es.profile.preferences}</MenuLabel>
      <ThemePrefs useWorldThemes={profile.useWorldThemes} personalTheme={profile.personalTheme} />
      <AppearanceControls />
      {!isGm && (
        <MenuOption icon={DownloadSimpleIcon} href="/sin-internet">
          {OFFLINE_MENU}
        </MenuOption>
      )}
      <MenuSeparator />
      <MenuOption icon={SquaresFourIcon} href="/panel">
        {es.panels.allWorlds}
      </MenuOption>
      <MenuOption icon={SignOutIcon} onClick={run} disabled={pending}>
        {es.auth.signOut}
      </MenuOption>
    </>
  );
}

/** Las pestañas de cada uno: cada una recuerda lo que tenía abierto al lado. */
function Tabs() {
  const { state, update, card, worldSlug, openTab, pin } = useWorkspace();
  const [picking, setPicking] = useState(false);
  const [over, setOver] = useState(false);
  const tabs = state.tabs.flatMap((tab, index) => {
    const found = card(tab.href);
    return found ? [{ ...tab, index, card: found }] : [];
  });

  /** Soltar sobre una pestaña: si era otra pestaña, cambia de lugar; si no, se suma. */
  const drop = (event: DragEvent, to?: number) => {
    const href = cardFromDrag(event);
    setOver(false);
    if (!href) return;
    event.preventDefault();
    event.stopPropagation();
    const from = state.tabs.findIndex((tab) => samePanel(worldSlug, tab.href, href));
    if (from < 0) pin(href);
    else if (to !== undefined) {
      update((before) => ({ ...before, tabs: moveItem(before.tabs, from, to) }));
    }
  };

  return (
    <div
      role="group"
      aria-label={es.panels.tabsLabel}
      onDragOver={(event) => {
        if (!dragsCard(event)) return;
        event.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={drop}
      className={`flex h-10 min-w-0 flex-1 items-center gap-1.5 rounded-[10px] ${
        over ? "ring-wiki-accent ring-2 ring-inset" : ""
      }`}
    >
      {tabs.map((tab) => {
        const current = state.currentTab === tab.href;
        return (
          <div
            key={tab.href}
            onDrop={(event) => drop(event, tab.index)}
            className={`flex h-[34px] max-w-48 min-w-11 shrink items-center overflow-hidden rounded-[10px] border ${
              current
                ? "bg-wiki-selected border-wiki-glass-line-strong text-wiki-text"
                : "bg-wiki-glass border-wiki-glass-line text-wiki-soft hover:bg-wiki-hover hover:text-wiki-text"
            }`}
          >
            <button
              type="button"
              draggable
              aria-current={current ? "true" : undefined}
              title={tab.card.title}
              onClick={() => openTab(tab.href)}
              onDragStart={(event) => startCardDrag(event, tab.href)}
              className="flex h-full min-w-0 items-center gap-1.5 pl-1.5"
            >
              <CardThumb card={tab.card} worldSlug={worldSlug} size={22} />
              <span className="truncate text-[13.5px] font-bold">{tab.card.title}</span>
            </button>
            <button
              type="button"
              aria-label={es.panels.closeTab(tab.card.title)}
              title={es.panels.closeTab(tab.card.title)}
              onClick={() =>
                update((before) => ({
                  ...before,
                  tabs: before.tabs.filter((one) => one.href !== tab.href),
                  currentTab: before.currentTab === tab.href ? null : before.currentTab,
                }))
              }
              className="text-wiki-muted hover:text-wiki-text grid h-full w-6 shrink-0 place-items-center"
            >
              <XIcon size={14} />
            </button>
          </div>
        );
      })}
      <IconButton icon={PlusIcon} label={es.panels.addTab} small onClick={() => setPicking(true)} />
      {picking && (
        <CardPicker
          title={es.panels.addTab}
          onPick={(href) => {
            pin(href);
            openTab(href);
            setPicking(false);
          }}
          onClose={() => setPicking(false)}
        />
      )}
    </div>
  );
}
