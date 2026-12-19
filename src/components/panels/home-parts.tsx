"use client";

import { useState, useSyncExternalStore } from "react";
import { FilePlusIcon } from "@/components/icons/file-plus";
import { CreatePageForm } from "@/components/pages/create-page-form";
import { es } from "@/i18n/es";
import { CardRow } from "./card-row";
import { useWorkspace } from "./workspace";

const relative = new Intl.RelativeTimeFormat("es", { numeric: "auto" });
function ago(at: number): string {
  const minutes = Math.round((at - Date.now()) / 60_000);
  if (minutes > -60) return relative.format(minutes, "minute");
  const hours = Math.round(minutes / 60);
  return hours > -24
    ? relative.format(hours, "hour")
    : relative.format(Math.round(hours / 24), "day");
}

const noSubscription = () => () => {};
const SHOWN = 6;

/** Lo último que abrió esta persona en este navegador. */
export function Recents() {
  const { state, card } = useWorkspace();
  // El servidor no conoce los recientes ni la hora: se dibujan recién en el navegador
  const ready = useSyncExternalStore(
    noSubscription,
    () => true,
    () => false,
  );
  const items = state.recents
    .flatMap((item) => {
      const found = card(item.href);
      return found ? [{ ...item, card: found }] : [];
    })
    .slice(0, SHOWN);
  return (
    <section aria-label={es.panels.recents}>
      <h2 className="font-display mb-1 text-[22px] font-bold">{es.panels.recents}</h2>
      {ready && items.length === 0 && (
        <p className="text-wiki-muted text-sm">{es.panels.recentsEmpty}</p>
      )}
      {ready &&
        items.map((item) => (
          <CardRow
            key={item.href}
            card={item.card}
            note={undefined}
            plain
            end={
              <time className="text-wiki-muted shrink-0 pr-2 text-[12.5px]">{ago(item.at)}</time>
            }
          />
        ))}
    </section>
  );
}

/** «Nueva página», el botón principal del inicio del GM. */
export function NewPageButton({
  worldId,
  templates,
}: {
  worldId: string;
  templates: { id: string; name: string; icon: string | null }[];
}) {
  const { worldSlug } = useWorkspace();
  const [open, setOpen] = useState(false);
  return open ? (
    <CreatePageForm
      worldId={worldId}
      worldSlug={worldSlug}
      label={es.pages.newPage}
      templates={templates}
      startAs="page"
      onClose={() => setOpen(false)}
    />
  ) : (
    <button
      type="button"
      onClick={() => setOpen(true)}
      className="bg-wiki-accent text-wiki-bg rounded-wiki flex min-h-11 items-center gap-2 self-start px-4 font-semibold md:min-h-10"
    >
      <FilePlusIcon size={18} /> {es.pages.newPage}
    </button>
  );
}
