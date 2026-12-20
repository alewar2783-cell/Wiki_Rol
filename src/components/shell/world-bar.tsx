"use client";

import Image from "next/image";
import Link from "next/link";
import { type DragEvent, type ReactNode, useState } from "react";
import { BookOpenTextIcon } from "@/components/icons/book-open-text";
import { BookOpenTextFillIcon } from "@/components/icons/book-open-text-fill";
import { CaretDownIcon } from "@/components/icons/caret-down";
import { CastleTurretIcon } from "@/components/icons/castle-turret";
import { CastleTurretFillIcon } from "@/components/icons/castle-turret-fill";
import { ChatTeardropTextIcon } from "@/components/icons/chat-teardrop-text";
import { ChatTeardropTextFillIcon } from "@/components/icons/chat-teardrop-text-fill";
import { CompassIcon } from "@/components/icons/compass";
import { CompassFillIcon } from "@/components/icons/compass-fill";
import { EyeIcon } from "@/components/icons/eye";
import { HouseSimpleIcon } from "@/components/icons/house-simple";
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
import { useSignOut } from "@/components/auth/sign-out-button";
import { NotificationBell } from "@/components/notifications/notification-bell";
import { AvatarUploader } from "@/components/profile/avatar-uploader";
import { AppearanceControls } from "@/components/profile/appearance";
import { CardThumb, KIND_ICONS } from "@/components/panels/card-icon";
import { CardPicker } from "@/components/panels/card-picker";
import { useWorkspace } from "@/components/panels/workspace";
import { openSearch } from "@/components/search/search-dialog";
import { es } from "@/i18n/es";
import type { SectionId } from "@/lib/panels/cards";
import { cardFromDrag, dragsCard, startCardDrag } from "@/lib/panels/drag";
import { samePanel } from "@/lib/panels/routes";
import { moveItem } from "@/lib/panels/workspace";
import { IconButton, Menu, MenuLabel, MenuOption, MenuSeparator } from "./ui";

export type WorldBarProps = {
  /** Debajo del nombre del mundo: la partida en curso, o con quién se juega. */
  context: string;
  worlds: { slug: string; name: string }[];
  /** Los selectores de partida, participación y «Ver como», y el interruptor del tema. */
  switchers: ReactNode;
  /** El GM administra el mundo (no mientras «ve como»). */
  admin: boolean;
  /** El selector de «Ver como» (solo el GM), y si ahora está mirando como alguien. */
  viewAs: ReactNode;
  viewAsActive: boolean;
  profile: { name: string; avatarUrl: string | null; email: string | null };
};

/** Los apartados: el actual va con el ícono relleno. */
export function sectionIcon(id: SectionId, isCurrent: boolean, isGm: boolean): IconComponent {
  switch (id) {
    case "wiki":
      return isCurrent ? BookOpenTextFillIcon : BookOpenTextIcon;
    case "people":
      return isCurrent ? UsersThreeFillIcon : UsersThreeIcon;
    case "world":
      if (isGm) return isCurrent ? MapTrifoldFillIcon : MapTrifoldIcon;
      return isCurrent ? CompassFillIcon : CompassIcon;
    case "dungeons":
      return isCurrent ? CastleTurretFillIcon : CastleTurretIcon;
    case "requests":
      return isCurrent ? ChatTeardropTextFillIcon : ChatTeardropTextIcon;
  }
}

/** La barra de arriba (en PC y tableta). */
export function WorldBar({
  context,
  worlds,
  switchers,
  admin,
  viewAs,
  viewAsActive,
  profile,
}: WorldBarProps) {
  const { worldSlug, worldName, sections, section, setSection, isGm, state, goHome } =
    useWorkspace();
  const { card } = useWorkspace();
  return (
    <header className="relative z-30 hidden h-13 shrink-0 items-center gap-1 px-2 md:flex">
      {/* El nombre lleva al inicio del mundo; la flechita, a cambiar de mundo y a sus ajustes */}
      <div className="flex items-center">
        <button
          type="button"
          onClick={goHome}
          title={es.panels.worldHome}
          className="hover:bg-wiki-hover rounded-wiki flex h-10 max-w-52 items-center gap-2.5 pr-2 pl-1 text-left"
        >
          <WorldMark name={worldName} />
          <span className="min-w-0 max-[66rem]:hidden">
            <span className="font-display text-wiki-title block truncate text-[17px] leading-tight font-bold">
              {worldName}
            </span>
            <span className="text-wiki-muted block truncate text-[12.5px] leading-tight">
              {context}
            </span>
          </span>
        </button>
        <Menu
          label={es.panels.context}
          keepOpen
          width="w-80"
          triggerClass="text-wiki-muted hover:bg-wiki-hover hover:text-wiki-text aria-expanded:bg-wiki-hover rounded-wiki grid h-10 w-8 place-items-center"
          trigger={<CaretDownIcon size={14} />}
        >
          <ContextOptions
            worlds={worlds}
            switchers={switchers}
            currentSlug={worldSlug}
            admin={admin}
          />
        </Menu>
      </div>

      <nav aria-label={es.panels.sectionsLabel} className="ml-2 flex gap-0.5">
        {sections.map((one) => {
          const current = one.id === section && !state.currentTab;
          const Icon = sectionIcon(one.id, current, isGm);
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
              className="text-wiki-soft bg-wiki-glass border-wiki-glass-line hover:bg-wiki-hover hover:text-wiki-text aria-[current]:bg-wiki-selected aria-[current]:border-wiki-glass-line-strong aria-[current]:text-wiki-text aria-[current]:[&>svg]:text-wiki-accent flex h-9 items-center gap-2 rounded-[10px] border px-3 text-[15px] font-bold whitespace-nowrap"
            >
              <Icon size={20} className="shrink-0" />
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
        className="bg-wiki-glass border-wiki-glass-line text-wiki-muted hover:bg-wiki-hover hover:text-wiki-text flex h-9 shrink-0 rounded-[10px] border items-center gap-2 px-2.5 min-[90rem]:w-44"
      >
        <MagnifyingGlassIcon size={18} />
        <span className="hidden flex-1 text-left min-[90rem]:inline">{es.panels.filter}</span>
        <kbd className="hidden font-sans text-[12.5px] min-[90rem]:inline">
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
              size={20}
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
        triggerClass="hover:bg-wiki-hover aria-expanded:bg-wiki-hover rounded-full grid size-10 shrink-0 place-items-center"
        trigger={<Avatar profile={profile} size={30} />}
      >
        <ProfileOptions worlds={worlds} profile={profile} />
      </Menu>
    </header>
  );
}

export const Count = ({ value }: { value: number | undefined }) =>
  value ? (
    <span
      aria-label={es.panels.pendingCount(value)}
      className="text-wiki-accent font-sans text-[12.5px] font-semibold tabular-nums"
    >
      {value}
    </span>
  ) : null;

const WorldMark = ({ name }: { name: string }) => (
  <span
    aria-hidden
    className="bg-wiki-selected text-wiki-text font-display grid size-[30px] shrink-0 place-items-center rounded text-lg font-bold uppercase"
  >
    {name.slice(0, 1)}
  </span>
);

/** Cambiar de mundo, de partida, de personaje o de aspecto. */
export function ContextOptions({
  worlds,
  switchers,
  currentSlug,
  admin,
}: {
  worlds: WorldBarProps["worlds"];
  switchers: ReactNode;
  currentSlug: string;
  admin: boolean;
}) {
  const { goHome } = useWorkspace();
  const others = worlds.filter((world) => world.slug !== currentSlug);
  return (
    <>
      <MenuOption icon={HouseSimpleIcon} onClick={goHome}>
        {es.panels.worldHome}
      </MenuOption>
      <div className="flex flex-col gap-2.5 px-2.5 py-2 empty:hidden">{switchers}</div>
      {others.length > 0 && (
        <>
          <MenuSeparator />
          <MenuLabel>{es.panels.worlds}</MenuLabel>
          {others.map((world) => (
            <Link
              key={world.slug}
              href={`/w/${world.slug}`}
              className="hover:bg-wiki-hover flex min-h-11 items-center gap-2.5 rounded px-1.5 md:min-h-10"
            >
              <WorldMark name={world.name} />
              <span className="min-w-0 truncate">{world.name}</span>
            </Link>
          ))}
        </>
      )}
      {admin && (
        <>
          <MenuSeparator />
          <MenuLabel>{es.panels.worldSettings}</MenuLabel>
          <AdminOptions />
        </>
      )}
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

/** La foto de perfil, o la inicial si no hay. */
export function Avatar({ profile, size }: { profile: WorldBarProps["profile"]; size: number }) {
  return profile.avatarUrl ? (
    // unoptimized: la foto viene con una URL firmada temporal
    <Image
      src={profile.avatarUrl}
      alt=""
      width={size}
      height={size}
      unoptimized
      className="rounded-full object-cover"
      style={{ width: size, height: size }}
    />
  ) : (
    <span
      aria-hidden
      className="bg-wiki-selected text-wiki-text font-display grid place-items-center rounded-full font-bold uppercase"
      style={{ width: size, height: size, fontSize: size * 0.5 }}
    >
      {profile.name.slice(0, 1)}
    </span>
  );
}

/** El perfil: quién sos, tus mundos y personajes, cómo ves la app y salir. */
export function ProfileOptions({
  worlds,
  profile,
}: {
  worlds: WorldBarProps["worlds"];
  profile: WorldBarProps["profile"];
}) {
  const { pending, run } = useSignOut();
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
      <AppearanceControls />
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
      className={`rounded-wiki mx-1 flex h-11 min-w-0 flex-1 items-center gap-1 ${
        over ? "ring-wiki-accent ring-2 ring-inset" : ""
      }`}
    >
      {tabs.map((tab) => {
        const current = state.currentTab === tab.href;
        return (
          <div
            key={tab.href}
            onDrop={(event) => drop(event, tab.index)}
            className={`flex h-9 max-w-48 min-w-11 shrink items-center overflow-hidden rounded-[10px] border ${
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
              <CardThumb card={tab.card} worldSlug={worldSlug} size={24} />
              <span
                className={`font-display truncate text-[15.5px] ${current ? "font-bold" : "font-medium"}`}
              >
                {tab.card.title}
              </span>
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
