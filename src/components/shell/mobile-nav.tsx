import { BookOpen, Dices, NotebookPen, ScrollText, UserSquare } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import Link from "next/link";
import { es } from "@/i18n/es";

const items: {
  label: string;
  icon: LucideIcon;
  active?: boolean;
  dice?: boolean;
  sheet?: boolean;
  journal?: boolean;
}[] = [
  { label: es.nav.wiki, icon: BookOpen, active: true },
  // La ficha del personaje activo (F5.5)
  { label: es.nav.sheet, icon: UserSquare, sheet: true },
  // Abren el panel de dados del mundo (F5.3)
  { label: es.nav.dice, icon: Dices, dice: true },
  { label: es.nav.log, icon: ScrollText, dice: true },
  // El diario del personaje activo (F6.1)
  { label: es.nav.journal, icon: NotebookPen, journal: true },
];

// Navegación inferior del móvil (DESIGN §1.1): lo que se usa durante la sesión.
export function MobileNav({
  sheetHref,
  journalHref,
}: {
  sheetHref?: string | undefined;
  journalHref?: string | undefined;
}) {
  return (
    <nav
      aria-label={es.shell.navigation}
      className="border-wiki-border bg-wiki-canvas fixed inset-x-0 bottom-0 z-20 grid grid-cols-5 border-t md:hidden"
    >
      {items.map(({ label, icon: Icon, active, dice, sheet, journal }) => {
        // min-h-14: objetivo táctil cómodo (≥ 44 px)
        const className = `flex min-h-14 flex-col items-center justify-center gap-0.5 text-xs ${
          active ? "text-wiki-accent" : "text-wiki-muted"
        }`;
        const href = sheet ? sheetHref : journal ? journalHref : undefined;
        return href ? (
          <Link key={label} href={href} className={className}>
            <Icon size={20} />
            {label}
          </Link>
        ) : (
          <a
            key={label}
            href="#"
            data-open-dice={dice ? "" : undefined}
            aria-current={active ? "page" : undefined}
            className={className}
          >
            <Icon size={20} />
            {label}
          </a>
        );
      })}
    </nav>
  );
}
