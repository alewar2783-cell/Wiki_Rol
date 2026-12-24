"use client";

import { BellIcon } from "@/components/icons/bell";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useState, useTransition } from "react";
import { es } from "@/i18n/es";
import { esUsage } from "@/i18n/usage";
import {
  getNotifications,
  markNotificationsRead,
  type Notification,
} from "@/server/actions/notifications";
import { pageHref } from "@/lib/page-path";

const REFRESH_MS = 30_000;

/** El texto de un aviso, con lo que el usuario puede ver ("???" si ya no ve la página). */
function describe(notification: Notification): string {
  const title = notification.pageTitle ?? es.requests.hiddenPage;
  switch (notification.kind) {
    case "knowledge_request":
      return es.notifications.newRequest(notification.who ?? "", title);
    case "request_resolved":
      return es.notifications.resolved(
        title,
        notification.status ? es.requests.status[notification.status].toLowerCase() : "",
      );
    case "revealed":
      return es.notifications.revealed(title);
    case "note_shared":
      return es.notifications.noteShared(notification.who ?? "", title);
    case "dm_absent":
      return esUsage.absentNotice(notification.who ?? "");
    case "ai_proposal":
      // Sin página: la IA del GM propuso una nueva
      if (notification.pageTitle === null) return es.notifications.ai.newPage;
      return es.notifications.ai.ai_proposal(title);
    default:
      return es.notifications.ai[notification.kind](title);
  }
}

/** Adónde lleva un aviso al pulsarlo. */
function hrefOf(worldSlug: string, notification: Notification): string {
  if (notification.kind === "knowledge_request" && notification.requestId)
    return `/w/${worldSlug}/solicitudes/${notification.requestId}`;
  if (
    (notification.kind === "revealed" || notification.kind === "note_shared") &&
    notification.pageId
  )
    return pageHref(worldSlug, notification.pageId);
  // La lista de quién puede crear mundos está en el panel
  if (notification.kind === "dm_absent") return "/panel";
  if (notification.kind.startsWith("ai_")) return `/w/${worldSlug}/propuestas`;
  return `/w/${worldSlug}/solicitudes`;
}

const relative = new Intl.RelativeTimeFormat("es", { numeric: "auto" });
function ago(iso: string): string {
  const minutes = Math.round((new Date(iso).getTime() - Date.now()) / 60_000);
  if (Math.abs(minutes) < 60) return relative.format(minutes, "minute");
  const hours = Math.round(minutes / 60);
  if (Math.abs(hours) < 24) return relative.format(hours, "hour");
  return relative.format(Math.round(hours / 24), "day");
}

/**
 * La campana (F6.6, NOTIF-01): contador de avisos sin leer y la lista. Se pregunta al servidor
 * cada medio minuto y al volver a la pestaña; los avisos no viajan solos (F-09).
 */
export function NotificationBell({ worldSlug }: { worldSlug: string }) {
  const pathname = usePathname();
  const [count, setCount] = useState(0);
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<Notification[] | null>(null);
  const [, startTransition] = useTransition();

  const refresh = useCallback(() => {
    // Si falla, queda el número que había
    void fetch(`/w/${worldSlug}/avisos`)
      .then(async (response) => {
        if (response.ok) setCount(await response.json());
      })
      .catch(() => {});
  }, [worldSlug]);

  useEffect(() => {
    refresh();
    const timer = window.setInterval(refresh, REFRESH_MS);
    const onFocus = () => refresh();
    window.addEventListener("focus", onFocus);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", onFocus);
    };
  }, [refresh, pathname]);

  const toggle = () => {
    const next = !open;
    setOpen(next);
    if (next) {
      setItems(null);
      startTransition(async () => setItems(await getNotifications(worldSlug)));
    }
  };

  const markAll = () =>
    startTransition(async () => {
      await markNotificationsRead(worldSlug);
      setItems((current) => current?.map((item) => ({ ...item, read: true })) ?? current);
      setCount(0);
    });

  const label = count > 0 ? es.notifications.bellUnread(count) : es.notifications.bell;
  return (
    <div className="relative">
      <button
        type="button"
        onClick={toggle}
        aria-label={label}
        title={label}
        aria-expanded={open}
        className="text-wiki-muted hover:bg-wiki-hover hover:text-wiki-text rounded-wiki relative grid size-11 place-items-center md:size-9"
      >
        <BellIcon size={20} />
        {count > 0 && (
          <span
            aria-hidden
            className="bg-wiki-accent text-wiki-bg absolute top-1 right-1 min-w-4 md:top-0 md:right-0 rounded-full px-1 text-center text-[10px] leading-4 font-bold"
          >
            {count > 9 ? "9+" : count}
          </span>
        )}
      </button>
      {open && (
        <>
          <div className="fixed inset-0 z-30" onClick={() => setOpen(false)} aria-hidden />
          <div
            role="dialog"
            aria-label={es.notifications.title}
            className="border-wiki-border bg-wiki-panel rounded-wiki absolute right-0 z-40 mt-1 w-80 max-w-[calc(100vw-1.5rem)] border text-sm shadow-lg"
          >
            <div className="border-wiki-border flex items-center justify-between border-b px-3 py-2">
              <p className="font-bold">{es.notifications.title}</p>
              {items?.some((item) => !item.read) && (
                <button type="button" onClick={markAll} className="text-xs underline">
                  {es.notifications.markAll}
                </button>
              )}
            </div>
            {items === null ? (
              <p className="text-wiki-muted px-3 py-2">{es.notifications.loading}</p>
            ) : items.length === 0 ? (
              <p className="text-wiki-muted px-3 py-2">{es.notifications.empty}</p>
            ) : (
              <ul className="max-h-96 overflow-y-auto">
                {items.map((item) => (
                  <li key={item.id}>
                    <Link
                      href={hrefOf(worldSlug, item)}
                      onClick={() => {
                        setOpen(false);
                        if (!item.read) {
                          setCount((current) => Math.max(0, current - 1));
                          void markNotificationsRead(worldSlug, [item.id]);
                        }
                      }}
                      className={`hover:bg-wiki-canvas flex gap-2 px-3 py-2 ${
                        item.read ? "text-wiki-muted" : ""
                      }`}
                    >
                      <span
                        aria-hidden
                        className={`mt-1.5 size-2 shrink-0 rounded-full ${
                          item.read ? "" : "bg-wiki-accent"
                        }`}
                      />
                      <span className="min-w-0 flex-1">
                        <span className="block">{describe(item)}</span>
                        <span className="text-wiki-muted block text-xs">{ago(item.createdAt)}</span>
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </>
      )}
    </div>
  );
}
