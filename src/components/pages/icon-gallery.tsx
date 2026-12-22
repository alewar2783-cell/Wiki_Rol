"use client";

import { type KeyboardEvent, useState } from "react";
import { es } from "@/i18n/es";
import { type GalleryIcon, ICON_GALLERY, ICON_GROUPS } from "@/lib/theme/page-icon-gallery";
import { GalleryIconView } from "./page-icon-view";

const t = es.theme.pageIcon;

/** Minúsculas y sin tildes: «dragon» y «Pocion» también encuentran. */
const normalize = (text: string) =>
  text
    .toLocaleLowerCase("es")
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "");

/** Los íconos de cada grupo que van con lo escrito (en el nombre, en sus palabras o en el nombre del grupo). */
export function searchGallery(query: string) {
  const wanted = normalize(query.trim());
  return ICON_GROUPS.map((group) => ({
    group,
    icons: ICON_GALLERY[group].filter((key) =>
      [t.icons[key], t.groups[group]].some((text) =>
        normalize(text)
          .split(/[\s,]+/)
          .some((word) => word.startsWith(wanted)),
      ),
    ),
  })).filter((entry) => entry.icons.length > 0);
}

/** El primer nombre de «Espada, arma, guerra»: lo que se lee; lo demás solo sirve para buscar. */
export const iconName = (key: GalleryIcon) => t.icons[key].split(",")[0]!;

/**
 * La grilla de íconos con su buscador. Con el teclado es una sola parada de Tab: las flechas pasan de ícono en ícono y
 * Enter elige.
 */
export function IconGallery({
  current,
  disabled,
  onPick,
}: {
  current: GalleryIcon | null;
  disabled: boolean;
  onPick(key: GalleryIcon): void;
}) {
  const [query, setQuery] = useState("");
  const [focused, setFocused] = useState<GalleryIcon | null>(current);
  const found = searchGallery(query);
  const shown: GalleryIcon[] = found.flatMap((entry) => entry.icons);
  const tabStop = focused && shown.includes(focused) ? focused : shown[0];

  const move = (event: KeyboardEvent<HTMLDivElement>) => {
    const buttons = [...event.currentTarget.querySelectorAll<HTMLButtonElement>("button")];
    const index = buttons.indexOf(event.target as HTMLButtonElement);
    const from = buttons[index];
    if (!from) return;
    let next: HTMLButtonElement | undefined;
    if (event.key === "ArrowRight") next = buttons[index + 1];
    else if (event.key === "ArrowLeft") next = buttons[index - 1];
    else if (event.key === "Home") next = buttons[0];
    else if (event.key === "End") next = buttons.at(-1);
    else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      // El más parecido en columna de la fila de al lado, aunque sea de otro grupo
      const here = from.getBoundingClientRect();
      const down = event.key === "ArrowDown";
      const rows = buttons
        .map((button) => ({ button, box: button.getBoundingClientRect() }))
        .filter(({ box }) => (down ? box.top > here.top + 1 : box.top < here.top - 1));
      const top = rows.reduce(
        (best, { box }) => (down ? Math.min(best, box.top) : Math.max(best, box.top)),
        down ? Infinity : -Infinity,
      );
      next = rows
        .filter(({ box }) => Math.abs(box.top - top) < 1)
        .sort(
          (a, b) => Math.abs(a.box.left - here.left) - Math.abs(b.box.left - here.left),
        )[0]?.button;
    } else return;
    event.preventDefault();
    next?.focus();
  };

  return (
    <>
      <input
        type="search"
        aria-label={t.search}
        placeholder={t.search}
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        className="border-wiki-border bg-wiki-bg rounded-wiki w-full border px-2 py-1 text-sm"
      />
      <p role="status" className={found.length === 0 ? "text-wiki-muted text-sm" : "sr-only"}>
        {found.length === 0 ? t.noResults : query.trim() ? t.results(shown.length) : ""}
      </p>
      <div
        onKeyDown={move}
        className="-mx-1 flex max-h-[min(45dvh,20rem)] flex-col gap-2 overflow-y-auto overscroll-contain px-1 pb-1"
      >
        {found.map(({ group, icons }) => (
          <div key={group} role="group" aria-label={t.groups[group]}>
            <p aria-hidden className="text-wiki-muted text-xs font-bold">
              {t.groups[group]}
            </p>
            <div className="grid grid-cols-[repeat(auto-fill,minmax(2.75rem,1fr))]">
              {icons.map((key) => (
                <button
                  key={key}
                  type="button"
                  aria-label={iconName(key)}
                  title={iconName(key)}
                  aria-pressed={key === current}
                  aria-disabled={disabled}
                  tabIndex={key === tabStop ? 0 : -1}
                  onFocus={() => setFocused(key)}
                  onClick={() => !disabled && onPick(key)}
                  className="hover:bg-wiki-hover rounded-wiki aria-pressed:border-wiki-accent aria-pressed:text-wiki-accent grid h-11 place-items-center border border-transparent -outline-offset-2"
                >
                  <GalleryIconView icon={key} size="24px" />
                </button>
              ))}
            </div>
          </div>
        ))}
      </div>
    </>
  );
}
