import { DiceFiveIcon } from "@/components/icons/dice-five";
import { IdentificationCardIcon } from "@/components/icons/identification-card";
import { MagnifyingGlassIcon } from "@/components/icons/magnifying-glass";
import { NotebookIcon } from "@/components/icons/notebook";
import { ScrollIcon } from "@/components/icons/scroll";
import { UserCircleIcon } from "@/components/icons/user-circle";
import Link from "next/link";
import type { ReactNode } from "react";
import { NotificationBell } from "@/components/notifications/notification-bell";
import { SearchDialog } from "@/components/search/search-dialog";
import { es } from "@/i18n/es";
import { MenuButton } from "./mobile-drawer";

// Barra superior (DESIGN §1). Dentro de un mundo muestra buscador, participación activa y dados;
// fuera (p. ej. en el panel) solo el nombre de la app y la cuenta.
// El buscador funciona desde F3.4; los dados y el registro llegan en F5.
type TopbarProps = {
  worldName?: string | undefined;
  worldHref?: string | undefined;
  /** Para el buscador (Ctrl+K). Sin él (vista previa del diseño) el buscador es solo de adorno. */
  worldSlug?: string | undefined;
  demo?: boolean | undefined;
  extra?: ReactNode;
  /** La ficha del personaje activo (F5.5). */
  sheetHref?: string | undefined;
  /** "Mi diario" (F6.1). */
  journalHref?: string | undefined;
};

export function Topbar({
  worldName,
  worldHref,
  worldSlug,
  demo = false,
  extra,
  sheetHref,
  journalHref,
}: TopbarProps) {
  const insideWorld = worldName !== undefined;

  return (
    <header className="border-wiki-border bg-wiki-canvas sticky top-0 z-20 flex h-14 items-center gap-3 border-b px-3 md:px-4">
      {insideWorld && <MenuButton />}

      {insideWorld ? (
        <Link
          href={worldHref ?? "/panel"}
          className="font-display text-wiki-accent truncate text-lg font-bold"
        >
          {worldName}
        </Link>
      ) : (
        <Link href="/panel" className="font-display text-wiki-accent truncate text-lg font-bold">
          {es.app.name}
        </Link>
      )}

      {insideWorld && (
        <>
          {/* Buscador global (NAV-05). En el móvil solo se ve la lupa. */}
          {worldSlug && worldName ? (
            <SearchDialog worldSlug={worldSlug} worldName={worldName} />
          ) : (
            <>
              <div className="border-wiki-border bg-wiki-bg text-wiki-muted rounded-wiki ml-auto hidden w-72 items-center gap-2 border px-3 py-1.5 text-sm md:flex">
                <MagnifyingGlassIcon size={16} />
                <span className="flex-1">{es.shell.searchPlaceholder}</span>
                <kbd className="font-mono text-xs">{es.shell.searchShortcut}</kbd>
              </div>
              <button
                type="button"
                aria-label={es.shell.searchPlaceholder}
                className="text-wiki-muted rounded-wiki ml-auto p-2 md:hidden"
              >
                <MagnifyingGlassIcon size={20} />
              </button>
            </>
          )}

          {extra}
          {/* Participación activa de ejemplo, solo en la vista previa del diseño */}
          {demo && (
            <span className="border-wiki-accent text-wiki-accent hidden rounded-full border px-3 py-1 text-sm sm:inline">
              Lyra · Los Lobos
            </span>
          )}

          {sheetHref && (
            <Link
              href={sheetHref}
              aria-label={es.playerSheets.mySheet}
              title={es.playerSheets.mySheet}
              className="text-wiki-muted hover:text-wiki-text rounded-wiki hidden p-2 md:block"
            >
              <IdentificationCardIcon size={20} />
            </Link>
          )}
          {journalHref && (
            <Link
              href={journalHref}
              aria-label={es.journals.myJournal}
              title={es.journals.myJournal}
              className="text-wiki-muted hover:text-wiki-text rounded-wiki hidden p-2 md:block"
            >
              <NotebookIcon size={20} />
            </Link>
          )}
          {/* Abren el panel de dados del mundo (src/components/dice, F5.3) */}
          <button
            type="button"
            data-open-dice="dice"
            aria-label={es.nav.dice}
            className="text-wiki-muted hover:text-wiki-text rounded-wiki hidden p-2 md:block"
          >
            <DiceFiveIcon size={20} />
          </button>
          <button
            type="button"
            data-open-dice="log"
            aria-label={es.shell.rollLog}
            className="text-wiki-muted hover:text-wiki-text rounded-wiki hidden p-2 md:block"
          >
            <ScrollIcon size={20} />
          </button>
        </>
      )}

      {/* F6.6: la campana de avisos (también en el móvil) */}
      {insideWorld && worldSlug && !demo && <NotificationBell worldSlug={worldSlug} />}
      <Link
        href="/panel"
        aria-label={es.shell.account}
        className={`text-wiki-muted hover:text-wiki-text rounded-wiki p-2 ${insideWorld ? "" : "ml-auto"}`}
      >
        <UserCircleIcon size={22} />
      </Link>
    </header>
  );
}
