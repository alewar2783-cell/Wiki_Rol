import { FilmSlateIcon } from "@/components/icons/film-slate";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { SessionTools } from "@/components/sessions/session-tools";
import { CopyLinkButton } from "@/components/worlds/copy-link-button";
import { es } from "@/i18n/es";
import { type RollEntry, sessionName } from "@/lib/dice/log";
import { describeSheetChange, type ReportLine, reportText } from "@/lib/sessions/report";
import { getSession, getSessionReport, listWorldSessions } from "@/server/queries/sessions";
import { getWorldContext } from "@/server/queries/worlds";
import { pageHref } from "@/lib/page-path";

export const metadata: Metadata = { title: `${es.sessions.report} — ${es.app.name}` };

const time = (iso: string) =>
  new Date(iso).toLocaleTimeString("es", { hour: "2-digit", minute: "2-digit" });
const day = (iso: string) =>
  new Date(iso).toLocaleDateString("es", { day: "numeric", month: "short", year: "numeric" });

// Informe de una sesión de juego (AUDIT-06): tiradas, cambios en las fichas, revelaciones y
// páginas creadas mientras duró. Sale de la auditoría, que guarda secretos: solo el GM (F-11).
export default function SessionReportPage(props: PageProps<"/w/[worldSlug]/sesiones/[sessionId]">) {
  return (
    <Suspense fallback={<p className="text-wiki-muted">{es.panel.loading}</p>}>
      <ReportContent params={props.params} />
    </Suspense>
  );
}

function rollLine(entry: RollEntry): ReportLine {
  const who = entry.who.gm
    ? es.dice.gm
    : entry.who.character
      ? `${entry.who.character} (${entry.who.player})`
      : entry.who.player;
  const what = entry.label ? `${entry.label} · ${entry.expression}` : entry.expression;
  const secret = entry.visibility === "gm" ? ` (${es.dice.secretBadge})` : "";
  const offline = entry.offline ? ` (${es.dice.offlineBadge})` : "";
  return {
    time: time(entry.createdAt),
    text: `${who} · ${what}: ${entry.result?.total ?? "—"}${secret}${offline}`,
  };
}

async function ReportContent({
  params,
}: {
  params: Promise<{ worldSlug: string; sessionId: string }>;
}) {
  const { worldSlug, sessionId } = await params;
  const world = await getWorldContext(worldSlug);
  if (!world || world.myRole !== "gm") notFound();
  const [session, report] = await Promise.all([getSession(sessionId), getSessionReport(sessionId)]);
  if (!session || !report) notFound();
  const others = ((await listWorldSessions(world.id)).get(session.playthroughId) ?? [])
    .filter((other) => other.id !== session.id)
    .map((other) => ({ id: other.id, name: sessionName(other) }));

  const name = sessionName(session);
  const sections = [
    { heading: es.sessions.rolls(report.rolls.length), lines: report.rolls.map(rollLine) },
    {
      heading: es.sessions.sheetChanges,
      lines: report.sheetChanges.flatMap((change) =>
        describeSheetChange(change.type, change.before, change.after).map((text) => ({
          time: time(change.at),
          text: `${change.character} · ${text}${change.actor ? ` (${change.actor})` : ""}`,
        })),
      ),
    },
    {
      heading: es.sessions.revelations,
      lines: report.revelations.map((item) => ({
        time: time(item.at),
        text: `${item.pageTitle}: ${es.sessions.revealed(
          es.sessions.visibilityNames[item.before] ?? item.before,
          es.sessions.visibilityNames[item.after] ?? item.after,
        )}`,
      })),
    },
    {
      heading: es.sessions.pagesCreated,
      lines: report.pagesCreated.map((item) => ({ time: time(item.at), text: item.pageTitle })),
    },
  ];
  // Enlaces a las páginas en los apartados que hablan de una
  const pageOf: (string | null)[][] = [
    report.rolls.map(() => null),
    report.sheetChanges.flatMap((change) =>
      describeSheetChange(change.type, change.before, change.after).map(() => change.pageId),
    ),
    report.revelations.map((item) => item.pageId),
    report.pagesCreated.map((item) => item.pageId),
  ];

  return (
    <div className="mx-auto flex max-w-[var(--canvas-max-width)] flex-col gap-6">
      <header className="flex flex-col gap-2">
        <Link href={`/w/${world.slug}`} className="text-wiki-link text-xs hover:underline">
          ← {es.sessions.back}
        </Link>
        <h1 className="font-display text-wiki-title flex items-center gap-3 text-3xl font-bold">
          <FilmSlateIcon size={28} /> {es.sessions.reportTitle(name)}
        </h1>
        <p className="text-wiki-muted text-sm">
          {day(session.startedAt)} · {time(session.startedAt)} –{" "}
          {session.endedAt ? time(session.endedAt) : es.sessions.inProgress}
          {session.auto && (
            <span title={es.sessions.autoHint} className="ml-2 rounded-full border px-2 text-xs">
              {es.sessions.auto}
            </span>
          )}
        </p>
        <p className="text-wiki-muted text-sm">{es.sessions.reportIntro}</p>
        <div className="flex flex-wrap items-center gap-3">
          <CopyLinkButton
            value={reportText(name, sections)}
            label={es.sessions.copyReport}
            copiedLabel={es.sessions.copied}
          />
          <Link
            href={`/w/${world.slug}/auditoria?session=${session.id}`}
            className="text-wiki-link text-xs hover:underline"
          >
            {es.sessions.seeAudit}
          </Link>
        </div>
      </header>

      <SessionTools
        // Al renombrar, el nombre nuevo llega del servidor y el formulario empieza de nuevo
        key={session.title ?? ""}
        worldSlug={world.slug}
        sessionId={session.id}
        title={session.title ?? ""}
        others={others}
      />

      {sections.map((section, index) => (
        <section key={section.heading} aria-label={section.heading} className="flex flex-col gap-2">
          <h2 className="text-xl font-bold">{section.heading}</h2>
          {section.lines.length === 0 ? (
            <p className="text-wiki-muted text-sm">{es.sessions.nothing}</p>
          ) : (
            <ul className="border-wiki-border bg-wiki-panel rounded-wiki divide-wiki-border divide-y border text-sm">
              {section.lines.map((line, at) => {
                const pageId = pageOf[index]?.[at] ?? null;
                return (
                  <li key={at} className="flex gap-3 px-3 py-2">
                    <span className="text-wiki-muted shrink-0 tabular-nums">{line.time}</span>
                    {pageId ? (
                      <Link href={pageHref(world.slug, pageId)} className="hover:underline">
                        {line.text}
                      </Link>
                    ) : (
                      <span>{line.text}</span>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      ))}
    </div>
  );
}
