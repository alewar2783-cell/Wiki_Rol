import Link from "next/link";
import { ArrowRightIcon } from "@/components/icons/arrow-right";
import { es } from "@/i18n/es";
import { sessionName } from "@/lib/dice/log";
import { pageHref } from "@/lib/page-path";
import type { GameSession } from "@/server/queries/sessions";

// «Próxima sesión» (inicio del jugador, sistema v2): arriba de todo, qué sesión viene y dónde quedaron. Todavía no hay
// fecha agendada (no existe en la base): se muestra el número que sigue y el resumen de la última, si se puede ver.

const t = es.panels.next;
const dateFormat = new Intl.DateTimeFormat("es", { dateStyle: "medium" });

/** Vista pura: `sessions` es la lista de la partida, la más nueva primero. */
export function NextSessionCard({
  worldSlug,
  sessions,
  report,
}: {
  worldSlug: string;
  sessions: GameSession[];
  /** El GM sin «Ver como…»: la última sin resumen lleva al informe de la sesión. */
  report: boolean;
}) {
  const last = sessions[0] ?? null;
  const live = last !== null && last.endedAt === null;
  const href = last
    ? last.summaryPageId
      ? pageHref(worldSlug, last.summaryPageId)
      : report
        ? `/w/${worldSlug}/sesiones/${last.id}`
        : null
    : null;

  const label = live ? es.panels.sessionNow : t.label;
  const heading = live ? sessionName(last) : t.next((last?.number ?? 0) + 1);
  const detail = last
    ? live
      ? null
      : t.lastWas(sessionName(last), dateFormat.format(new Date(last.endedAt ?? last.startedAt)))
    : t.first;

  return (
    <section
      aria-label={label}
      data-next-session
      className={`wiki-glass flex items-center gap-3 p-3 ${live ? "border-l-wiki-accent border-l-[3px]" : ""}`}
    >
      <div className="min-w-0 flex-1">
        <p className="t-label">{label}</p>
        <p className="text-[17px] leading-snug font-bold">{heading}</p>
        {detail && <p className="text-wiki-soft truncate text-[13.5px]">{detail}</p>}
      </div>
      {href && (
        <Link
          href={href}
          aria-label={t.open}
          title={t.open}
          className="text-wiki-muted hover:bg-wiki-hover hover:text-wiki-text rounded-wiki grid size-11 shrink-0 place-items-center md:size-9"
        >
          <ArrowRightIcon size={18} />
        </Link>
      )}
    </section>
  );
}
