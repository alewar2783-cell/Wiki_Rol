"use client";

import { ArrowCounterClockwiseIcon } from "@/components/icons/arrow-counter-clockwise";
import { CircleNotchIcon } from "@/components/icons/circle-notch";
import { useState, useTransition } from "react";
import { SETTLE_AUTOSAVE_EVENT } from "@/components/editor/editor-events";
import { es } from "@/i18n/es";
import { restoreSavePoint } from "@/server/actions/save-points";

// "Volver a esta versión" (ROLL-01). Pregunta dentro de la página (no con una ventana del
// navegador, que se puede bloquear) y siempre dice qué pasó.
export function RestoreButton({ batchId, name }: { batchId: string; name: string }) {
  const [asking, setAsking] = useState(false);
  const [message, setMessage] = useState<{ text: string; failed: boolean } | null>(null);
  const [pending, startTransition] = useTransition();

  const restore = () =>
    startTransition(async () => {
      // Que el editor termine de autoguardar antes (si no, lo último escrito pisaría la versión)
      const waits: Promise<unknown>[] = [];
      window.dispatchEvent(new CustomEvent(SETTLE_AUTOSAVE_EVENT, { detail: waits }));
      await Promise.all(waits);
      const result = await restoreSavePoint(batchId);
      setAsking(false);
      if (result.error) setMessage({ text: result.error, failed: true });
      else
        setMessage({
          text: result.unchanged ? es.savePoints.restoreUnchanged : es.savePoints.restored,
          failed: false,
        });
    });

  return (
    <div className="flex flex-col gap-1 text-xs">
      {asking ? (
        <div className="border-wiki-warning rounded-wiki flex flex-col gap-2 border p-2">
          <p>{es.savePoints.restoreAsk(name)}</p>
          <div className="flex gap-3">
            <button
              type="button"
              disabled={pending}
              onClick={restore}
              className="bg-wiki-accent text-wiki-bg rounded-wiki flex items-center gap-1 px-2 py-1 font-bold disabled:opacity-50"
            >
              {pending ? (
                <CircleNotchIcon size={12} className="animate-spin" />
              ) : (
                <ArrowCounterClockwiseIcon size={12} />
              )}
              {pending ? es.savePoints.restoring : es.savePoints.restoreYes}
            </button>
            <button
              type="button"
              disabled={pending}
              onClick={() => setAsking(false)}
              className="text-wiki-muted hover:text-wiki-text"
            >
              {es.savePoints.cancel}
            </button>
          </div>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => {
            setMessage(null);
            setAsking(true);
          }}
          className="text-wiki-link flex items-center gap-1 self-start hover:underline"
        >
          <ArrowCounterClockwiseIcon size={12} /> {es.savePoints.restore}
        </button>
      )}
      {message && (
        <p role="status" className={message.failed ? "text-wiki-danger" : "text-wiki-success"}>
          {message.text}
        </p>
      )}
    </div>
  );
}
