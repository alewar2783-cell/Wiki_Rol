"use client";

import { ChatTeardropTextIcon } from "@/components/icons/chat-teardrop-text";
import Link from "next/link";
import { useEffect, useRef, useState, useTransition } from "react";
import { es } from "@/i18n/es";
import {
  createKnowledgeRequest,
  createKnowledgeRequestFromEvent,
  createKnowledgeRequestFromMention,
  requestFromQuest,
} from "@/server/actions/requests";
import { ASK_ABOUT_EVENT, type AskAboutDetail } from "./ask-about-button";

/** Sobre qué se pide: un bloque que se ve, o un "???" (con su firma opaca, F6.5). */
type Part =
  ({ kind: "block" } & AskAboutDetail) | { kind: "mention"; ref: string; snippet: string };

/** Lo que se pulsa para pedir desde un "???" (REQ-01c). */
const HIDDEN_MENTION = "[data-mention-hidden][data-mention-ref]";
const LONG_PRESS_MS = 550;

const field = "border-wiki-border bg-wiki-bg rounded-wiki min-w-0 border px-2 py-1 text-sm";

/**
 * "Solicitar información" (REQ-01a), "Pedir más sobre esto" de una parte (REQ-01b) y, con clic
 * derecho o manteniendo pulsado un "???", pedir sobre ese enlace desconocido (REQ-01c): un motivo
 * y, si quiere, entradas de su diario como prueba. Pedir no revela nada (REQ-04): de un "???"
 * solo viaja su firma opaca, que traduce el servidor. En la línea de tiempo (F11b) se pide sobre
 * el "???" de un evento (`event`): solo viaja el id del evento.
 */
export function RequestInfo({
  worldSlug,
  journalEntries,
  showButton = true,
  ...target
}: (
  | { pageId: string; event?: never; quest?: never }
  | { event: { id: string; title: string }; pageId?: never; quest?: never }
  | {
      /** El «???» de una misión del diario (F11d): su partida y su id; la base sabe a qué página apunta. */
      quest: { playthroughId: string; id: string; title: string };
      pageId?: never;
      event?: never;
    }
) & {
  worldSlug: string;
  /** Entradas del diario del personaje activo, para usarlas como prueba. */
  journalEntries: { id: string; title: string }[];
  /** En su propio diario no hay "Solicitar información" de la página (sí desde un "???"). */
  showButton?: boolean;
}) {
  const { pageId, event: timelineEvent, quest } = target;
  const onPage = pageId !== undefined;
  const [open, setOpen] = useState(false);
  const [part, setPart] = useState<Part | null>(null);
  /** El menú "Solicitar información" abierto sobre un "???" (dónde y cuál). */
  const [menu, setMenu] = useState<{ x: number; y: number; part: Part } | null>(null);
  const [message, setMessage] = useState("");
  const [evidence, setEvidence] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const [busy, startBusy] = useTransition();
  const formRef = useRef<HTMLFormElement>(null);

  const openWith = (next: Part) => {
    setPart(next);
    setMenu(null);
    setOpen(true);
    setSent(false);
    setError(null);
    requestAnimationFrame(() => {
      formRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
      formRef.current?.querySelector("textarea")?.focus();
    });
  };

  // Un "Pedir más sobre esto" de un bloque abre el formulario con esa parte
  useEffect(() => {
    if (!onPage) return;
    const onAsk = (event: Event) =>
      openWith({ kind: "block", ...(event as CustomEvent<AskAboutDetail>).detail });
    window.addEventListener(ASK_ABOUT_EVENT, onAsk);
    return () => window.removeEventListener(ASK_ABOUT_EVENT, onAsk);
  }, [onPage]);

  // Clic derecho, o mantener pulsado en el móvil, sobre un "???" → menú "Solicitar información"
  useEffect(() => {
    if (!onPage) return;
    const mentionAt = (target: EventTarget | null): Part | null => {
      const span = target instanceof Element ? target.closest(HIDDEN_MENTION) : null;
      const ref = span?.getAttribute("data-mention-ref");
      if (!span || !ref) return null;
      // la frase donde está (solo para mostrarla aquí: no viaja)
      const row = span.closest("[id^='b-']") ?? span.parentElement;
      return { kind: "mention", ref, snippet: (row?.textContent ?? "").trim().slice(0, 160) };
    };
    const onContextMenu = (event: MouseEvent) => {
      const found = mentionAt(event.target);
      if (!found) return;
      event.preventDefault();
      setMenu({ x: event.clientX, y: event.clientY, part: found });
    };
    let timer: number | undefined;
    const onPointerDown = (event: PointerEvent) => {
      if (event.pointerType !== "touch") return;
      const found = mentionAt(event.target);
      if (!found) return;
      timer = window.setTimeout(
        () => setMenu({ x: event.clientX, y: event.clientY, part: found }),
        LONG_PRESS_MS,
      );
    };
    const cancel = () => window.clearTimeout(timer);
    document.addEventListener("contextmenu", onContextMenu);
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("pointerup", cancel);
    document.addEventListener("pointermove", cancel);
    return () => {
      document.removeEventListener("contextmenu", onContextMenu);
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("pointerup", cancel);
      document.removeEventListener("pointermove", cancel);
      cancel();
    };
  }, [onPage]);

  const contextMenu = menu && (
    <>
      <div className="fixed inset-0 z-40" onClick={() => setMenu(null)} aria-hidden />
      <div
        role="menu"
        aria-label={es.requests.unknownLink}
        style={{ left: menu.x, top: menu.y }}
        className="border-wiki-border bg-wiki-panel rounded-wiki fixed z-50 border p-1 text-sm shadow-lg"
      >
        <button
          type="button"
          role="menuitem"
          autoFocus
          onClick={() => openWith(menu.part)}
          className="rounded-wiki hover:bg-wiki-canvas flex items-center gap-2 px-2 py-1"
        >
          <ChatTeardropTextIcon size={14} aria-hidden /> {es.requests.ask}
        </button>
      </div>
    </>
  );

  const close = () => {
    setOpen(false);
    setPart(null);
    setError(null);
  };

  if (!open) {
    if (!showButton) return contextMenu || null;
    return (
      <div className="flex flex-wrap items-center gap-3 text-sm">
        {contextMenu}
        <button
          type="button"
          onClick={() => {
            setOpen(true);
            setSent(false);
          }}
          className="border-wiki-border hover:border-wiki-accent rounded-wiki flex items-center gap-2 border px-3 py-1"
        >
          <ChatTeardropTextIcon size={14} aria-hidden /> {es.requests.ask}
        </button>
        {sent && (
          <p role="status" className="text-wiki-muted">
            {es.requests.sent}{" "}
            <Link href={`/w/${worldSlug}/solicitudes`} className="text-wiki-link hover:underline">
              {es.requests.seeMine}
            </Link>
          </p>
        )}
      </div>
    );
  }

  return (
    <form
      ref={formRef}
      aria-label={es.requests.title}
      className="border-wiki-border bg-wiki-panel rounded-wiki flex flex-col gap-3 border p-3 text-sm"
      onSubmit={(event) => {
        event.preventDefault();
        startBusy(async () => {
          setError(null);
          const outcome = quest
            ? await requestFromQuest({
                worldSlug,
                playthroughId: quest.playthroughId,
                questId: quest.id,
                message,
                evidence,
              })
            : timelineEvent
              ? await createKnowledgeRequestFromEvent({
                  worldSlug,
                  eventId: timelineEvent.id,
                  message,
                  evidence,
                })
              : part?.kind === "mention"
                ? await createKnowledgeRequestFromMention({
                    worldSlug,
                    ref: part.ref,
                    message,
                    evidence,
                  })
                : await createKnowledgeRequest({
                    worldSlug,
                    pageId: target.pageId!,
                    message,
                    sourceBlockId: part?.blockId ?? null,
                    evidence,
                  });
          if (!outcome.ok) {
            setError(outcome.error);
            return;
          }
          setMessage("");
          setEvidence([]);
          setSent(true);
          close();
        });
      }}
    >
      <p className="font-bold">{es.requests.title}</p>
      <p className="text-wiki-muted text-xs">{es.requests.hint}</p>
      {quest ? (
        <p className="text-wiki-muted text-xs break-words">
          {es.requests.aboutQuest} {quest.title}
        </p>
      ) : timelineEvent ? (
        <p className="text-wiki-muted text-xs break-words">
          {es.requests.aboutEvent} {timelineEvent.title}
        </p>
      ) : part?.kind === "mention" ? (
        <div className="flex flex-col gap-1">
          <p className="text-wiki-muted text-xs">{es.requests.aboutUnknown}</p>
          <blockquote className="border-wiki-accent text-wiki-muted border-l-2 pl-2 italic">
            {part.snippet}
          </blockquote>
        </div>
      ) : part ? (
        <div className="flex items-start gap-2">
          <blockquote className="border-wiki-accent text-wiki-muted min-w-0 flex-1 border-l-2 pl-2 italic">
            <span className="sr-only">{es.requests.about} </span>
            {part.snippet}
          </blockquote>
          <button
            type="button"
            onClick={() => setPart(null)}
            className="text-wiki-muted hover:text-wiki-text text-xs underline"
          >
            {es.requests.wholePage}
          </button>
        </div>
      ) : (
        <p className="text-wiki-muted text-xs">{es.requests.wholePage}</p>
      )}
      <label className="flex flex-col gap-1">
        {es.requests.reason}
        <textarea
          required
          maxLength={1000}
          rows={3}
          value={message}
          onChange={(event) => setMessage(event.target.value)}
          placeholder={es.requests.reasonPlaceholder}
          className={field}
        />
      </label>
      {journalEntries.length > 0 && (
        <fieldset className="flex flex-col gap-1">
          <legend className="mb-1">{es.requests.evidence}</legend>
          {journalEntries.map((entry) => (
            <label key={entry.id} className="flex items-center gap-2 text-xs">
              <input
                type="checkbox"
                checked={evidence.includes(entry.id)}
                disabled={!evidence.includes(entry.id) && evidence.length >= 5}
                onChange={(event) =>
                  setEvidence((current) =>
                    event.target.checked
                      ? [...current, entry.id]
                      : current.filter((id) => id !== entry.id),
                  )
                }
              />
              {entry.title}
            </label>
          ))}
        </fieldset>
      )}
      {error && (
        <p role="alert" className="text-wiki-danger text-xs">
          {error}
        </p>
      )}
      <div className="flex gap-2">
        <button
          type="submit"
          disabled={busy || message.trim() === ""}
          className="bg-wiki-accent text-wiki-bg rounded-wiki px-3 py-1 font-bold disabled:opacity-50"
        >
          {busy ? es.requests.sending : es.requests.send}
        </button>
        <button
          type="button"
          onClick={close}
          className="border-wiki-border rounded-wiki border px-3 py-1"
        >
          {es.requests.cancel}
        </button>
      </div>
    </form>
  );
}
