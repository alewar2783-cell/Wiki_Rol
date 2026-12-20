import Link from "next/link";
import { es } from "@/i18n/es";
import { sessionName } from "@/lib/dice/log";
import { pageHref } from "@/lib/page-path";
import type { GameSession } from "@/server/queries/sessions";

// Las sesiones de la partida en el inicio del mundo: así un jugador llega a los resúmenes que puede ver (Ajustes es solo
// del GM). El resumen nace oculto: sin permiso, `summaryPageId` llega en null y no sale el enlace.

const t = es.panels.sessionList;
const dateFormat = new Intl.DateTimeFormat("es", { dateStyle: "medium" });

/** Vista pura: la lista de la partida, la más nueva primero. */
export function SessionList({
  worldSlug,
  sessions,
  report,
}: {
  worldSlug: string;
  sessions: GameSession[];
  /** El GM sin «Ver como…»: cada sesión lleva también a su informe. */
  report: boolean;
}) {
  if (sessions.length === 0) return null;
  return (
    <section aria-label={t.title}>
      <h2 className="mb-1 text-[17px] font-bold">{t.title}</h2>
      <ul className="flex flex-col">
        {sessions.map((session) => (
          <li
            key={session.id}
            className="border-wiki-line flex min-h-11 items-center gap-3 border-t py-1.5 first:border-t-0"
          >
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[14px] font-semibold">
                {sessionName(session)}
              </span>
              <span className="text-wiki-muted block text-[12.5px]">
                {session.endedAt
                  ? dateFormat.format(new Date(session.startedAt))
                  : es.panels.sessionNow}
              </span>
            </span>
            {session.summaryPageId && (
              <Link
                href={pageHref(worldSlug, session.summaryPageId)}
                className="btn btn-sm btn-quiet"
              >
                {t.summary}
              </Link>
            )}
            {report && (
              <Link
                href={`/w/${worldSlug}/sesiones/${session.id}`}
                className="btn btn-sm btn-quiet"
              >
                {t.report}
              </Link>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
