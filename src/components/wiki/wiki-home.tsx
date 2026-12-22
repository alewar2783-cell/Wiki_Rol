"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { CaretLeftIcon } from "@/components/icons/caret-left";
import { CaretRightIcon } from "@/components/icons/caret-right";
import { CheckIcon } from "@/components/icons/check";
import { FileTextIcon } from "@/components/icons/file-text";
import { FolderIcon } from "@/components/icons/folder";
import { PencilSimpleIcon } from "@/components/icons/pencil-simple";
import { PlusIcon } from "@/components/icons/plus";
import { TrashIcon } from "@/components/icons/trash";
import { UsersThreeIcon } from "@/components/icons/users-three";
import { RenamePageForm } from "@/components/pages/rename-page-form";
import { PageIconView } from "@/components/pages/page-icon-view";
import { CardThumb } from "@/components/panels/card-icon";
import { hasPageIcon } from "@/lib/theme/page-icon";
import { IconButton } from "@/components/shell/ui";
import { es } from "@/i18n/es";
import { stepPosition } from "@/lib/wiki/sections";
import { movePage } from "@/server/actions/pages";
import { createSection, deleteSection } from "@/server/actions/wiki-sections";

const t = es.wikiHome;

export type WikiSection = {
  id: string;
  title: string;
  icon: string | null;
  position: string;
  href: string;
  pages: number;
  image: string | null;
  isCollection: boolean;
  hidden: boolean;
};

const cardBox =
  "border-wiki-glass-line bg-wiki-glass text-wiki-text flex h-full flex-col overflow-hidden rounded-[var(--wiki-radius-panel)] border";

/** La portada de la Wiki: las secciones como tarjetas y, para el GM, cómo ordenarlas. */
export function WikiHome({
  worldSlug,
  worldName,
  canEdit,
  sections,
  loose,
}: {
  worldSlug: string;
  worldName: string;
  canEdit: boolean;
  sections: WikiSection[];
  /** Las páginas que no están en ninguna sección. */
  loose: { id: string; title: string; href: string }[];
}) {
  const [editing, setEditing] = useState(false);
  const [asking, setAsking] = useState<{ id: string; what: "rename" | "remove" } | null>(null);
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const edit = canEdit && editing;

  const run = (work: () => Promise<string | null>) =>
    start(async () => {
      const problem = await work();
      setError(problem);
      if (!problem) {
        setAsking(null);
        setAdding(false);
      }
    });
  const move = (id: string, step: -1 | 1) => {
    const position = stepPosition(
      sections.map((one) => ({ ...one, children: [] })),
      id,
      step,
    );
    if (position) run(async () => (await movePage(id, null, position)).error);
  };

  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-5">
      <header className="flex flex-wrap items-end gap-3">
        <div className="min-w-0 flex-1">
          <h1 className="font-display text-wiki-title text-[33px] leading-[1.05] font-bold text-balance">
            {t.title(worldName)}
          </h1>
          <p className="text-wiki-muted mt-1.5">{edit ? t.editHint : t.hint}</p>
        </div>
        {canEdit && (
          <button
            type="button"
            className="btn"
            aria-pressed={editing}
            onClick={() => {
              setEditing(!editing);
              setAsking(null);
              setAdding(false);
              setError(null);
            }}
          >
            {editing ? <CheckIcon size={16} /> : <PencilSimpleIcon size={16} />}
            {editing ? t.done : t.edit}
          </button>
        )}
      </header>
      {error && (
        <p role="alert" className="text-wiki-danger text-sm">
          {error}
        </p>
      )}

      <ul
        aria-label={t.sectionsLabel}
        aria-busy={pending}
        className="grid grid-cols-[repeat(auto-fill,minmax(min(13.75rem,100%),1fr))] gap-3"
      >
        {sections.map((one, index) => {
          const question = asking?.id === one.id ? asking.what : null;
          const caption = (
            <span className="flex flex-1 items-start gap-2.5 px-3 pt-2.5 pb-3">
              <CardThumb
                card={{ kind: one.isCollection ? "collection" : "folder", icon: one.icon }}
                worldSlug={worldSlug}
                size={24}
              />
              <span className="min-w-0">
                <span className="font-display block text-xl leading-tight font-bold break-words">
                  {one.title}
                </span>
                <span className="text-wiki-muted block text-xs">
                  {t.pages(one.pages)}
                  {one.hidden && ` · ${es.pages.badgeGm}`}
                </span>
              </span>
            </span>
          );
          const picture = (
            <span
              aria-hidden
              // en el celular, sin imagen alcanza con el renglón de abajo, que ya lleva su ícono
              className={`bg-wiki-control text-wiki-muted aspect-video place-items-center bg-cover bg-center sm:grid ${one.image ? "grid" : "hidden"}`}
              style={one.image ? { backgroundImage: `url("${one.image}")` } : undefined}
            >
              {one.image ? null : hasPageIcon(one.icon) ? (
                <span className="text-[30px] leading-none">
                  <PageIconView icon={one.icon} worldSlug={worldSlug} size="40px" />
                </span>
              ) : (
                <FolderIcon size={30} />
              )}
            </span>
          );
          if (!edit) {
            return (
              <li key={one.id}>
                <Link
                  href={one.href}
                  className={`${cardBox} hover:border-wiki-glass-line-strong ${one.hidden ? "border-dashed" : ""}`}
                >
                  {picture}
                  {caption}
                </Link>
              </li>
            );
          }
          return (
            <li key={one.id} className={`${cardBox} border-wiki-glass-line-strong border-dashed`}>
              <div
                role="toolbar"
                aria-label={t.toolbar(one.title)}
                className="border-wiki-glass-line flex items-center gap-0.5 border-b p-1"
              >
                <IconButton
                  icon={CaretLeftIcon}
                  label={t.before(one.title)}
                  disabled={pending || index === 0}
                  onClick={() => move(one.id, -1)}
                />
                <IconButton
                  icon={CaretRightIcon}
                  label={t.after(one.title)}
                  disabled={pending || index === sections.length - 1}
                  onClick={() => move(one.id, 1)}
                />
                <span className="flex-1" />
                <IconButton
                  icon={PencilSimpleIcon}
                  label={t.rename(one.title)}
                  disabled={pending}
                  onClick={() => setAsking({ id: one.id, what: "rename" })}
                />
                {!one.isCollection && (
                  <IconButton
                    icon={TrashIcon}
                    label={t.remove(one.title)}
                    disabled={pending}
                    onClick={() => setAsking({ id: one.id, what: "remove" })}
                  />
                )}
              </div>
              {picture}
              {question === "rename" ? (
                <div className="p-3">
                  <RenamePageForm
                    pageId={one.id}
                    title={one.title}
                    onDone={() => setAsking(null)}
                  />
                </div>
              ) : (
                caption
              )}
              {question === "remove" && (
                <div
                  role="group"
                  aria-label={t.remove(one.title)}
                  className="flex flex-col gap-2 px-3 pb-3 text-sm"
                >
                  <p>{t.removeQuestion}</p>
                  <span className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      className="btn text-wiki-danger"
                      disabled={pending}
                      onClick={() =>
                        run(async () => {
                          const result = await deleteSection({ worldSlug, pageId: one.id });
                          return result.ok ? null : result.error;
                        })
                      }
                    >
                      {t.removeConfirm}
                    </button>
                    <button type="button" className="btn" onClick={() => setAsking(null)}>
                      {es.savePoints.cancel}
                    </button>
                  </span>
                </div>
              )}
            </li>
          );
        })}
        {!edit && (
          <li>
            <Link
              href={`/w/${worldSlug}/personajes`}
              className={`${cardBox} hover:border-wiki-glass-line-strong`}
            >
              <span
                aria-hidden
                className="bg-wiki-control text-wiki-muted hidden aspect-video place-items-center sm:grid"
              >
                <UsersThreeIcon size={30} />
              </span>
              <span className="flex items-start gap-2.5 px-3 pt-2.5 pb-3">
                <UsersThreeIcon size={20} className="text-wiki-muted mt-0.5 shrink-0" />
                <span>
                  <span className="font-display block text-xl leading-tight font-bold">
                    {t.characters}
                  </span>
                  <span className="text-wiki-muted block text-xs">{t.charactersHint}</span>
                </span>
              </span>
            </Link>
          </li>
        )}
        {edit && (
          <li>
            {adding ? (
              <form
                className={`${cardBox} min-h-36 justify-center gap-2 border-dashed p-3`}
                onSubmit={(event) => {
                  event.preventDefault();
                  const title = String(new FormData(event.currentTarget).get("title") ?? "");
                  run(async () => {
                    const result = await createSection(worldSlug, title);
                    return result.ok ? null : result.error;
                  });
                }}
              >
                <label className="flex flex-col gap-1 text-sm">
                  {t.newName}
                  <input
                    name="title"
                    required
                    maxLength={200}
                    autoFocus
                    className="border-wiki-border bg-wiki-bg rounded-wiki border px-2 py-1.5"
                  />
                </label>
                <p className="text-wiki-muted text-xs">{t.newHint}</p>
                <span className="flex flex-wrap gap-2">
                  <button type="submit" className="btn" disabled={pending}>
                    {es.pages.create}
                  </button>
                  <button type="button" className="btn" onClick={() => setAdding(false)}>
                    {es.savePoints.cancel}
                  </button>
                </span>
              </form>
            ) : (
              <button
                type="button"
                onClick={() => setAdding(true)}
                className={`${cardBox} text-wiki-muted hover:text-wiki-text hover:border-wiki-glass-line-strong min-h-36 w-full items-center justify-center gap-1.5 border-dashed`}
              >
                <PlusIcon size={20} />
                {t.add}
              </button>
            )}
          </li>
        )}
      </ul>

      {loose.length > 0 && (
        <section aria-labelledby="wiki-sueltas">
          <h2 id="wiki-sueltas" className="t-label mb-1.5">
            {t.loose}
          </h2>
          <ul className="grid grid-cols-[repeat(auto-fill,minmax(min(13.75rem,100%),1fr))] gap-x-3">
            {loose.map((one) => (
              <li key={one.id}>
                <Link
                  href={one.href}
                  className="hover:bg-wiki-hover rounded-wiki flex min-h-11 items-center gap-2 px-2 md:min-h-9"
                >
                  <FileTextIcon size={16} className="text-wiki-muted shrink-0" />
                  <span className="truncate">{one.title}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
