"use client";

import { MessageCircleQuestion } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState, useTransition } from "react";
import { es } from "@/i18n/es";
import { createKnowledgeRequest } from "@/server/actions/requests";
import { ASK_ABOUT_EVENT, type AskAboutDetail } from "./ask-about-button";

const field = "border-wiki-border bg-wiki-bg rounded-wiki min-w-0 border px-2 py-1 text-sm";

/**
 * "Solicitar información" (REQ-01a) y "Pedir más sobre esto" de una parte (REQ-01b): un motivo y,
 * si quiere, entradas de su diario como prueba. Pedir no revela nada (REQ-04): solo se puede
 * pedir sobre lo que ya se ve.
 */
export function RequestInfo({
  worldSlug,
  pageId,
  journalEntries,
}: {
  worldSlug: string;
  pageId: string;
  /** Entradas del diario del personaje activo, para usarlas como prueba. */
  journalEntries: { id: string; title: string }[];
}) {
  const [open, setOpen] = useState(false);
  const [part, setPart] = useState<AskAboutDetail | null>(null);
  const [message, setMessage] = useState("");
  const [evidence, setEvidence] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const [busy, startBusy] = useTransition();
  const formRef = useRef<HTMLFormElement>(null);

  // Un "Pedir más sobre esto" de un bloque abre el formulario con esa parte
  useEffect(() => {
    const onAsk = (event: Event) => {
      setPart((event as CustomEvent<AskAboutDetail>).detail);
      setOpen(true);
      setSent(false);
      setError(null);
      requestAnimationFrame(() => {
        formRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
        formRef.current?.querySelector("textarea")?.focus();
      });
    };
    window.addEventListener(ASK_ABOUT_EVENT, onAsk);
    return () => window.removeEventListener(ASK_ABOUT_EVENT, onAsk);
  }, []);

  const close = () => {
    setOpen(false);
    setPart(null);
    setError(null);
  };

  if (!open) {
    return (
      <div className="flex flex-wrap items-center gap-3 text-sm">
        <button
          type="button"
          onClick={() => {
            setOpen(true);
            setSent(false);
          }}
          className="border-wiki-border hover:border-wiki-accent rounded-wiki flex items-center gap-2 border px-3 py-1"
        >
          <MessageCircleQuestion size={14} aria-hidden /> {es.requests.ask}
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
          const outcome = await createKnowledgeRequest({
            worldSlug,
            pageId,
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
      {part ? (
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
