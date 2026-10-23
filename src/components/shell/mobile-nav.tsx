import { BookOpen, Dices, NotebookPen, ScrollText, UserSquare } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { es } from "@/i18n/es";

const items: { label: string; icon: LucideIcon; active?: boolean }[] = [
  { label: es.nav.wiki, icon: BookOpen, active: true },
  { label: es.nav.sheet, icon: UserSquare },
  { label: es.nav.dice, icon: Dices },
  { label: es.nav.log, icon: ScrollText },
  { label: es.nav.journal, icon: NotebookPen },
];

// Navegación inferior del móvil (DESIGN §1.1): lo que se usa durante la sesión.
export function MobileNav() {
  return (
    <nav
      aria-label={es.shell.navigation}
      className="border-wiki-border bg-wiki-canvas fixed inset-x-0 bottom-0 z-20 grid grid-cols-5 border-t md:hidden"
    >
      {items.map(({ label, icon: Icon, active }) => (
        <a
          key={label}
          href="#"
          aria-current={active ? "page" : undefined}
          // min-h-14: objetivo táctil cómodo (≥ 44 px)
          className={`flex min-h-14 flex-col items-center justify-center gap-0.5 text-xs ${
            active ? "text-wiki-accent" : "text-wiki-muted"
          }`}
        >
          <Icon size={20} />
          {label}
        </a>
      ))}
    </nav>
  );
}
