"use client";

import Link from "next/link";
import { useState, useSyncExternalStore } from "react";
import { CaretRightIcon } from "@/components/icons/caret-right";
import { ChatTeardropTextIcon } from "@/components/icons/chat-teardrop-text";
import { FilePlusIcon } from "@/components/icons/file-plus";
import { CreatePageForm } from "@/components/pages/create-page-form";
import { HandIcon } from "@/components/icons/hand";
import { es } from "@/i18n/es";
import type { AttentionItem } from "@/lib/panels/attention";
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
export function Recents({ title = es.panels.recents }: { title?: string }) {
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
    <section aria-label={title}>
      <h2 className="t-label mb-1.5">{title}</h2>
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

const ATTENTION_ICONS = { request: ChatTeardropTextIcon, delivery: HandIcon };

/** «Para atender»: un renglón por cosa que espera respuesta. Sin nada pendiente no se dibuja. */
export function Attention({ items }: { items: AttentionItem[] }) {
  if (items.length === 0) return null;
  return (
    <section aria-label={es.panels.attention.title}>
      <h2 className="t-label mb-1.5">{es.panels.attention.title}</h2>
      <ul>
        {items.map((item) => {
          const Icon = ATTENTION_ICONS[item.kind];
          return (
            <li key={`${item.kind}-${item.href}`}>
              <Link
                href={item.href}
                className="rounded-wiki hover:bg-wiki-hover flex min-h-11 items-center gap-2.5 px-1 md:min-h-9"
              >
                <Icon size={18} className="shrink-0" />
                <span className="min-w-0 flex-1">{item.text}</span>
                <CaretRightIcon size={14} className="text-wiki-muted shrink-0" />
              </Link>
            </li>
          );
        })}
      </ul>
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
    <button type="button" onClick={() => setOpen(true)} className="btn btn-primary self-start">
      <FilePlusIcon size={18} /> {es.pages.newPage}
    </button>
  );
}
