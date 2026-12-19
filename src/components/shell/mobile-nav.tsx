"use client";

import type { IconComponent } from "@/components/icons/icon";
import { BookOpenTextIcon } from "@/components/icons/book-open-text";
import { DiceFiveIcon } from "@/components/icons/dice-five";
import { IdentificationCardIcon } from "@/components/icons/identification-card";
import { NotebookIcon } from "@/components/icons/notebook";
import { ScrollIcon } from "@/components/icons/scroll";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import {
  DICE_PANEL_EVENT,
  type DicePanelState,
  type PanelMode,
} from "@/components/dice/dice-events";
import { es } from "@/i18n/es";
import { samePagePath as samePage } from "@/lib/page-path";

type Item = {
  key: "wiki" | "sheet" | PanelMode | "journal";
  label: string;
  icon: IconComponent;
};

const items: Item[] = [
  { key: "wiki", label: es.nav.wiki, icon: BookOpenTextIcon },
  // La ficha del personaje activo (F5.5)
  { key: "sheet", label: es.nav.sheet, icon: IdentificationCardIcon },
  // Abren el panel de dados del mundo (F5.3): la bandeja o solo el registro
  { key: "dice", label: es.nav.dice, icon: DiceFiveIcon },
  { key: "log", label: es.nav.log, icon: ScrollIcon },
  // El diario del personaje activo (F6.1)
  { key: "journal", label: es.nav.journal, icon: NotebookIcon },
];

// Navegación inferior del móvil (DESIGN §1.1): lo que se usa durante la sesión.
// Marca dónde estás: la ficha o el diario por la dirección, y "Dados" / "Registro" mientras
// su panel está abierto (lo avisa el panel de dados).
export function MobileNav({
  worldHref,
  sheetHref,
  journalHref,
}: {
  worldHref?: string | undefined;
  sheetHref?: string | undefined;
  journalHref?: string | undefined;
}) {
  const pathname = usePathname();
  const [panel, setPanel] = useState<DicePanelState>({ open: false, mode: "dice" });

  useEffect(() => {
    const onPanel = (event: Event) => setPanel((event as CustomEvent<DicePanelState>).detail);
    window.addEventListener(DICE_PANEL_EVENT, onPanel);
    return () => window.removeEventListener(DICE_PANEL_EVENT, onPanel);
  }, []);

  const current: Item["key"] = panel.open
    ? panel.mode
    : sheetHref && samePage(pathname, sheetHref)
      ? "sheet"
      : journalHref && samePage(pathname, journalHref)
        ? "journal"
        : "wiki";

  return (
    <nav
      aria-label={es.shell.navigation}
      className="border-wiki-border bg-wiki-canvas fixed inset-x-0 bottom-0 z-20 grid grid-cols-5 border-t md:hidden"
    >
      {items.map(({ key, label, icon: Icon }) => {
        const active = current === key;
        // min-h-14: objetivo táctil cómodo (≥ 44 px)
        const className = `flex min-h-14 flex-col items-center justify-center gap-0.5 text-xs ${
          active ? "text-wiki-accent" : "text-wiki-muted"
        }`;
        const href =
          key === "wiki"
            ? worldHref
            : key === "sheet"
              ? sheetHref
              : key === "journal"
                ? journalHref
                : undefined;
        return href ? (
          <Link
            key={key}
            href={href}
            aria-current={active ? "page" : undefined}
            className={className}
          >
            <Icon size={20} />
            {label}
          </Link>
        ) : (
          <a
            key={key}
            href="#"
            data-open-dice={key === "dice" || key === "log" ? key : undefined}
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
