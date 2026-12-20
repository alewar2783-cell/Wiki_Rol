"use client";

import { useRouter } from "@/components/panels/panel-context";
import { useState, useTransition } from "react";
import { es } from "@/i18n/es";
import { mergeSession, renameSession } from "@/server/actions/sessions";

// Herramientas del GM en el informe de una sesión (F5.6, AUDIT-05): renombrarla (una automática
// renombrada ya no se cierra sola) o unirla a otra sesión de la misma partida.

export function SessionTools({
  worldSlug,
  sessionId,
  title,
  others,
}: {
  worldSlug: string;
  sessionId: string;
  title: string;
  /** Las otras sesiones de la partida ("Sesión 2: La cripta"). */
  others: { id: string; name: string }[];
}) {
  const router = useRouter();
  const [name, setName] = useState(title);
  const [into, setInto] = useState(others[0]?.id ?? "");
  const [error, setError] = useState<string | null>(null);
  const [busy, startBusy] = useTransition();
  const field = "border-wiki-border bg-wiki-bg rounded-wiki min-w-0 border px-2 py-1 text-sm";
  const button =
    "border-wiki-border hover:border-wiki-accent rounded-wiki border px-2 py-1 text-sm disabled:opacity-50";

  return (
    <div className="border-wiki-border bg-wiki-panel rounded-wiki flex flex-col gap-3 border p-3">
      <form
        className="flex flex-wrap items-end gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          startBusy(async () => {
            setError(null);
            const outcome = await renameSession({ worldSlug, sessionId, title: name });
            if (!outcome.ok) setError(outcome.error);
          });
        }}
      >
        <label className="flex min-w-48 flex-1 flex-col gap-1 text-xs">
          {es.sessions.rename}
          <input
            value={name}
            maxLength={120}
            onChange={(event) => setName(event.target.value)}
            placeholder={es.sessions.renamePlaceholder}
            className={field}
          />
        </label>
        <button type="submit" disabled={busy} className={button}>
          {es.sessions.rename}
        </button>
      </form>

      {others.length === 0 ? (
        <p className="text-wiki-muted text-xs">{es.sessions.mergeNone}</p>
      ) : (
        <form
          className="flex flex-wrap items-end gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            if (!into) return;
            startBusy(async () => {
              setError(null);
              const outcome = await mergeSession({ worldSlug, from: sessionId, into });
              if (!outcome.ok) {
                setError(outcome.error);
                return;
              }
              // Esta sesión ya no existe: se va al informe de la otra
              router.push(`/w/${worldSlug}/sesiones/${into}`);
            });
          }}
        >
          <label className="flex min-w-48 flex-1 flex-col gap-1 text-xs">
            {es.sessions.merge}
            <select
              value={into}
              onChange={(event) => setInto(event.target.value)}
              className={field}
            >
              {others.map((other) => (
                <option key={other.id} value={other.id}>
                  {other.name}
                </option>
              ))}
            </select>
          </label>
          <button type="submit" disabled={busy} className={button}>
            {es.sessions.mergeInto(others.find((other) => other.id === into)?.name ?? "")}
          </button>
          <p className="text-wiki-muted w-full text-[11px]">{es.sessions.mergeHint}</p>
        </form>
      )}

      {error && (
        <p role="alert" className="text-wiki-danger text-xs">
          {error}
        </p>
      )}
    </div>
  );
}
