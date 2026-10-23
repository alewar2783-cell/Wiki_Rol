import { Dices, Menu, ScrollText, Search, UserCircle } from "lucide-react";
import { es } from "@/i18n/es";

// Barra superior (DESIGN §1). En F0 es solo visual: los botones aún no hacen nada.
export function Topbar() {
  return (
    <header className="border-wiki-border bg-wiki-canvas sticky top-0 z-20 flex h-14 items-center gap-3 border-b px-3 md:px-4">
      <button
        type="button"
        aria-label={es.shell.openMenu}
        className="text-wiki-muted hover:text-wiki-text rounded-wiki p-2 md:hidden"
      >
        <Menu size={20} />
      </button>

      <span className="font-display text-wiki-accent truncate text-lg font-bold">
        {es.shell.sidebarTitle}
      </span>

      {/* Buscador global (NAV-05). En el móvil solo se ve la lupa. */}
      <div className="border-wiki-border bg-wiki-bg text-wiki-muted rounded-wiki ml-auto hidden w-72 items-center gap-2 border px-3 py-1.5 text-sm md:flex">
        <Search size={16} />
        <span className="flex-1">{es.shell.searchPlaceholder}</span>
        <kbd className="font-mono text-xs">{es.shell.searchShortcut}</kbd>
      </div>
      <button
        type="button"
        aria-label={es.shell.searchPlaceholder}
        className="text-wiki-muted ml-auto rounded-wiki p-2 md:hidden"
      >
        <Search size={20} />
      </button>

      {/* Participación activa (R-02): con qué personaje y en qué partida juegas */}
      <span className="border-wiki-accent text-wiki-accent hidden rounded-full border px-3 py-1 text-sm sm:inline">
        🧝 Lyra · Los Lobos ▾
      </span>

      <button
        type="button"
        aria-label={es.nav.dice}
        className="text-wiki-muted hover:text-wiki-text hidden rounded-wiki p-2 md:block"
      >
        <Dices size={20} />
      </button>
      <button
        type="button"
        aria-label={es.shell.rollLog}
        className="text-wiki-muted hover:text-wiki-text hidden rounded-wiki p-2 md:block"
      >
        <ScrollText size={20} />
      </button>
      <button
        type="button"
        aria-label={es.shell.account}
        className="text-wiki-muted hover:text-wiki-text rounded-wiki p-2"
      >
        <UserCircle size={22} />
      </button>
    </header>
  );
}
