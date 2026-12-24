"use client";

import { useState, useTransition } from "react";
import { EyeIcon } from "@/components/icons/eye";
import { EyeSlashIcon } from "@/components/icons/eye-slash";
import { PlusIcon } from "@/components/icons/plus";
import { PushPinIcon } from "@/components/icons/push-pin";
import { XIcon } from "@/components/icons/x";
import { CardThumb } from "@/components/panels/card-icon";
import { CardPicker } from "@/components/panels/card-picker";
import { useWorkspace } from "@/components/panels/workspace";
import Link from "next/link";
import { es } from "@/i18n/es";
import { sheetExtras } from "@/i18n/sheet-extras";
import { cardHref, toPlaceable } from "@/lib/boards/surface";
import type { PageAnchor } from "@/lib/boards/types";
import { pageHref } from "@/lib/page-path";
import type { Card } from "@/lib/panels/cards";
import { type Arrangement, MAX_PINS } from "@/lib/sheets/arrangement";
import { removeAnchor, setAnchorVisibility } from "@/server/actions/anchors";
import { place } from "@/server/actions/boards";
import { sheetCard } from "./look";
import { FoldSection } from "./fold-section";

// «Ancladas acá», arriba de las notas: páginas, mapas y fichas a mano. Hay dos clases, en una sola lista:
// las del GM (tabla `anchors`; nacen «Solo GM» y la base le manda al jugador solo las que ve) y las del jugador, que van
// en el acomodo de su ficha. El GM no agrega nada al acomodo: el jugador lo recibe entero y vería ids de cosas ocultas.

const t = sheetExtras.pins;
const iconButton =
  "text-wiki-muted hover:text-wiki-text hover:bg-wiki-hover rounded-wiki grid size-8 shrink-0 place-items-center disabled:opacity-40 pointer-coarse:size-11";

const anchorHref = (worldSlug: string, card: PageAnchor["card"]) =>
  card.type === "page" ? pageHref(worldSlug, card.id, card.title) : cardHref(worldSlug, card);
const anchorKind = (card: PageAnchor["card"]): Card["kind"] =>
  card.type === "map" ? "map" : card.type === "dungeon" ? "dungeon" : "page";

export function SheetPins({
  worldSlug,
  sheetId,
  pageId,
  anchors,
  mode,
  pins,
  change,
}: {
  worldSlug: string;
  sheetId: string;
  /** La página de las notas: ahí van las anclas del GM. */
  pageId: string;
  /** Las del GM que quien mira puede ver. */
  anchors: PageAnchor[];
  mode: "owner" | "gm" | "read";
  /** Las del jugador (direcciones). */
  pins: readonly string[];
  /** Cambiar el acomodo; sin él (todavía no se leyó) no se tocan las del jugador. */
  change?: (edit: (current: Arrangement) => Arrangement) => void;
}) {
  const { card } = useWorkspace();
  const [picking, setPicking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, start] = useTransition();
  const run = (task: () => Promise<{ ok: true } | { ok: false; error: string }>) =>
    start(async () => {
      const outcome = await task();
      setError(outcome.ok ? null : outcome.error);
    });
  const canAdd = mode === "gm" || (mode === "owner" && change !== undefined);
  // Lo que dejó de verse no aparece, pero conserva su lugar por si vuelve (como los accesos)
  const own = pins.flatMap((href) => {
    const found = card(href);
    return found ? [{ href, card: found }] : [];
  });
  if (!canAdd && anchors.length + own.length === 0) return null;

  const pick = (href: string) => {
    setPicking(false);
    setError(null);
    if (mode === "owner") {
      if (pins.length >= MAX_PINS) return setError(t.limit);
      change?.((current) => ({ ...current, pins: [...new Set([...current.pins, href])] }));
      return;
    }
    const found = card(href);
    const target = found && toPlaceable(found, worldSlug);
    if (!target || target.id === pageId) return setError(t.notAllowed);
    run(() => place(worldSlug, { type: "page", pageId }, { type: target.type, id: target.id }));
  };

  return (
    <FoldSection
      sheetId={sheetId}
      foldKey="pins"
      title={t.title}
      icon={<PushPinIcon size={20} aria-hidden />}
      count={anchors.length + own.length || undefined}
      actions={
        canAdd && (
          <button
            type="button"
            disabled={busy}
            onClick={() => setPicking(true)}
            className="btn btn-sm pointer-coarse:min-h-11"
          >
            <PlusIcon size={14} aria-hidden />
            {t.add}
          </button>
        )
      }
    >
      {error && (
        <p role="alert" className="text-wiki-danger mb-2 text-sm">
          {error}
        </p>
      )}
      {anchors.length + own.length === 0 && <p className="text-wiki-muted text-sm">{t.empty}</p>}
      <ul className="grid gap-1.5 pane-md:grid-cols-2">
        {anchors.map(({ id, card: one, manage }) => (
          <Pin
            key={id}
            worldSlug={worldSlug}
            href={anchorHref(worldSlug, one)}
            title={one.title}
            icon={one.icon}
            kind={anchorKind(one)}
          >
            {mode === "gm" && manage && (
              <>
                {manage.visibility === "gm" && (
                  <span className="border-wiki-gm-line bg-wiki-gm-tint text-wiki-gm rounded-full border border-dashed px-2 text-xs font-bold">
                    {t.onlyGm}
                  </span>
                )}
                <button
                  type="button"
                  disabled={busy}
                  aria-label={manage.visibility === "gm" ? t.show(one.title) : t.hide(one.title)}
                  title={manage.visibility === "gm" ? t.show(one.title) : t.hide(one.title)}
                  onClick={() =>
                    run(() =>
                      setAnchorVisibility(worldSlug, id, {
                        visibility: manage.visibility === "gm" ? "all" : "gm",
                        visibleTo: [],
                      }),
                    )
                  }
                  className={iconButton}
                >
                  {manage.visibility === "gm" ? (
                    <EyeSlashIcon size={15} aria-hidden />
                  ) : (
                    <EyeIcon size={15} aria-hidden />
                  )}
                </button>
                <RemovePin
                  title={one.title}
                  disabled={busy}
                  onClick={() => run(() => removeAnchor(worldSlug, id))}
                />
              </>
            )}
          </Pin>
        ))}
        {own.map(({ href, card: one }) => (
          <Pin
            key={href}
            worldSlug={worldSlug}
            href={one.href}
            title={one.title}
            icon={one.icon}
            kind={one.kind}
          >
            {mode === "owner" && change && (
              <RemovePin
                title={one.title}
                onClick={() =>
                  change((current) => ({
                    ...current,
                    pins: current.pins.filter((pin) => pin !== href),
                  }))
                }
              />
            )}
          </Pin>
        ))}
      </ul>
      {picking && <CardPicker title={t.add} onPick={pick} onClose={() => setPicking(false)} />}
    </FoldSection>
  );
}

function RemovePin({
  title,
  onClick,
  disabled = false,
}: {
  title: string;
  onClick: () => void;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      aria-label={t.remove(title)}
      title={t.remove(title)}
      onClick={onClick}
      className={iconButton}
    >
      <XIcon size={13} aria-hidden />
    </button>
  );
}

function Pin({
  worldSlug,
  href,
  title,
  icon,
  kind,
  children,
}: {
  worldSlug: string;
  href: string;
  title: string;
  icon?: string | null;
  kind: Card["kind"];
  children: React.ReactNode;
}) {
  return (
    <li className={`${sheetCard} flex min-w-0 items-center gap-1.5 px-2 py-1`}>
      <Link
        href={href}
        className="hover:text-wiki-link flex min-h-9 min-w-0 flex-1 items-center gap-2 pointer-coarse:min-h-11"
      >
        <CardThumb card={{ kind, icon: icon ?? null }} worldSlug={worldSlug} size={26} />
        <span className="min-w-0 flex-1 truncate text-sm font-bold">{title}</span>
        <span className="text-wiki-muted shrink-0 text-xs">{es.panels.kinds[kind]}</span>
      </Link>
      {children}
    </li>
  );
}
