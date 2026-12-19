"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { ColumnsPlusRightIcon } from "@/components/icons/columns-plus-right";
import { EyeIcon } from "@/components/icons/eye";
import { LockSimpleIcon } from "@/components/icons/lock-simple";
import { WarningIcon } from "@/components/icons/warning";
import { besideButton } from "@/components/pages/page-tree";
import { es } from "@/i18n/es";
import type { Card } from "@/lib/panels/cards";
import { startCardDrag } from "@/lib/panels/drag";
import { samePanel } from "@/lib/panels/routes";
import { CardThumb } from "./card-icon";
import { useWorkspace } from "./workspace";

/** Una tarjeta en una lista: la imagen, el nombre, una línea chica y, al pasar, «abrir al lado». */
export function CardRow({
  card,
  note = card.note,
  end,
  plain = false,
}: {
  card: Card;
  note?: string | undefined;
  /** Algo a la derecha (una fecha, botones). */
  end?: ReactNode;
  /** Sin marcar si está abierta. */
  plain?: boolean;
}) {
  const { worldSlug, main, state, open } = useWorkspace();
  const index = plain
    ? -1
    : [main, ...state.side].findIndex((href) => samePanel(worldSlug, href, card.href));
  const current = index >= 0 && index === state.active;
  return (
    <div
      className={`rounded-wiki group flex items-center ${
        current ? "bg-wiki-selected" : index >= 0 ? "bg-wiki-panel" : "hover:bg-wiki-hover"
      }`}
    >
      <Link
        href={card.href}
        aria-current={current ? "page" : undefined}
        draggable
        onDragStart={(event) => startCardDrag(event, card.href)}
        className={`rounded-wiki flex min-w-0 flex-1 items-center gap-2.5 px-1 ${
          note ? "min-h-12 py-1" : "min-h-12 md:min-h-[34px]"
        }`}
      >
        <CardThumb card={card} worldSlug={worldSlug} size={note ? 36 : 28} />
        <span className="min-w-0 flex-1">
          <span
            className={`block truncate ${note ? "font-display text-[16.5px] leading-tight font-medium" : ""}`}
          >
            {card.title}
          </span>
          {note && (
            <span className="text-wiki-muted block truncate text-[12.5px] leading-snug">
              {note}
            </span>
          )}
        </span>
        {card.visibility === "gm" && (
          <LockSimpleIcon
            size={14}
            className="shrink-0 text-[var(--vis-gm)]"
            aria-label={es.pages.badgeGm}
          />
        )}
        {card.visibility === "custom" && (
          <EyeIcon
            size={14}
            className="shrink-0 text-[var(--vis-custom)]"
            aria-label={es.pages.badgeCustom}
          />
        )}
        {card.unknown && (
          <WarningIcon
            size={14}
            className="shrink-0 text-[var(--vis-unknown)]"
            aria-label={es.pages.unknownBanner}
          />
        )}
      </Link>
      {!plain && (
        <button
          type="button"
          onClick={() => open(card.href, "beside")}
          aria-label={es.panels.openBeside(card.title)}
          title={es.panels.beside}
          className={besideButton}
        >
          <ColumnsPlusRightIcon size={16} />
        </button>
      )}
      {end}
    </div>
  );
}
