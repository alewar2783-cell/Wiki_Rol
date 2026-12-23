import { ClockCounterClockwiseIcon } from "@/components/icons/clock-counter-clockwise";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { z } from "zod";
import { es } from "@/i18n/es";
import { auditTables } from "@/i18n/es-gm";
import { sessionName } from "@/lib/dice/log";
import { auditChanges } from "@/lib/sessions/report";
import { type AuditFilters, getAuditLog, listWorldSessions } from "@/server/queries/sessions";
import { getWorldBySlug, getWorldContext } from "@/server/queries/worlds";

export const metadata: Metadata = { title: `${es.audit.title} — ${es.app.name}` };

const when = new Intl.DateTimeFormat("es", { dateStyle: "medium", timeStyle: "short" });
const VIAS = ["web", "ai", "system", "restore", "offline"] as const;
const OPS = ["insert", "update", "delete"] as const;

// Panel de auditoría (AUDIT-03): todo lo que se ha creado, cambiado o borrado en el mundo, con
// filtros por persona, partida, sesión, página, vía y tipo de cambio. Solo el GM (guarda valores
// antiguos, incluidos secretos). Los filtros van en la dirección (?actor=…): se pueden enlazar.
export default function AuditPage(props: PageProps<"/w/[worldSlug]/auditoria">) {
  return (
    <Suspense fallback={<p className="text-wiki-muted">{es.panel.loading}</p>}>
      <AuditContent params={props.params} searchParams={props.searchParams} />
    </Suspense>
  );
}

const uuid = z.uuid();
const pick = (value: string | string[] | undefined) => (typeof value === "string" ? value : "");
const asUuid = (value: string) => (uuid.safeParse(value).success ? value : undefined);

async function AuditContent({
  params,
  searchParams,
}: {
  params: Promise<{ worldSlug: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [{ worldSlug }, query] = await Promise.all([params, searchParams]);
  const world = await getWorldContext(worldSlug);
  if (!world || world.myRole !== "gm") notFound();

  const via = pick(query.via);
  const op = pick(query.op);
  const before = Number(pick(query.before));
  const filters: AuditFilters = {
    actor: asUuid(pick(query.actor)),
    playthrough: asUuid(pick(query.playthrough)),
    session: asUuid(pick(query.session)),
    page: asUuid(pick(query.page)),
    via: (VIAS as readonly string[]).includes(via) ? via : undefined,
    op: (OPS as readonly string[]).includes(op) ? op : undefined,
    before: Number.isInteger(before) && before > 0 ? before : undefined,
  };
  const [detail, sessions, log] = await Promise.all([
    getWorldBySlug(worldSlug),
    listWorldSessions(world.id),
    getAuditLog(world.id, filters),
  ]);
  const playthroughName = new Map(
    world.playthroughOptions.map((option) => [option.id, option.label]),
  );
  const sessionOptions = [...sessions].flatMap(([playthroughId, list]) =>
    list.map((session) => ({
      id: session.id,
      label: `${playthroughName.get(playthroughId) ?? "—"} · ${sessionName(session)}`,
    })),
  );
  const pageTitle = filters.page
    ? (log.entries.find((entry) => entry.pageId === filters.page)?.pageTitle ?? "?")
    : null;

  // La dirección con los mismos filtros (y otra página de resultados)
  const linkWith = (extra: Record<string, string>) => {
    const params = new URLSearchParams();
    for (const [key, value] of Object.entries({ ...filters, before: undefined, ...extra })) {
      if (value) params.set(key, String(value));
    }
    return `/w/${world.slug}/auditoria?${params.toString()}`;
  };
  const field = "border-wiki-border bg-wiki-bg rounded-wiki border px-2 py-1 text-sm";

  return (
    <div className="mx-auto flex max-w-[calc(var(--canvas-max-width)+8rem)] flex-col gap-6">
      <header className="flex flex-col gap-2">
        <h1 className="font-display text-wiki-title flex items-center gap-3 text-3xl font-bold">
          <ClockCounterClockwiseIcon size={28} /> {es.audit.title}
        </h1>
        <p className="text-wiki-muted text-sm">{es.audit.intro}</p>
      </header>

      {/* Filtros: un formulario normal (GET), funciona sin JavaScript */}
      <form
        method="get"
        aria-label={es.audit.filters}
        className="border-wiki-border bg-wiki-panel rounded-wiki grid gap-2 border p-3 pane-sm:grid-cols-3"
      >
        <label className="flex flex-col gap-1 text-xs">
          {es.audit.actor}
          <select name="actor" defaultValue={filters.actor ?? ""} className={field}>
            <option value="">{es.audit.any}</option>
            {(detail?.members ?? []).map((member) => (
              <option key={member.userId} value={member.userId}>
                {member.displayName}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-xs">
          {es.audit.playthrough}
          <select name="playthrough" defaultValue={filters.playthrough ?? ""} className={field}>
            <option value="">{es.audit.any}</option>
            {world.playthroughOptions.map((option) => (
              <option key={option.id} value={option.id}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-xs">
          {es.audit.session}
          <select name="session" defaultValue={filters.session ?? ""} className={field}>
            <option value="">{es.audit.any}</option>
            {sessionOptions.map((option) => (
              <option key={option.id} value={option.id}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-xs">
          {es.audit.via}
          <select name="via" defaultValue={filters.via ?? ""} className={field}>
            <option value="">{es.audit.any}</option>
            {VIAS.map((value) => (
              <option key={value} value={value}>
                {es.audit.vias[value]}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-xs">
          {es.audit.op}
          <select name="op" defaultValue={filters.op ?? ""} className={field}>
            <option value="">{es.audit.any}</option>
            {OPS.map((value) => (
              <option key={value} value={value}>
                {es.audit.ops[value]}
              </option>
            ))}
          </select>
        </label>
        {filters.page && <input type="hidden" name="page" value={filters.page} />}
        <div className="flex items-end gap-3">
          <button
            type="submit"
            className="bg-wiki-accent text-wiki-bg rounded-wiki px-3 py-1 text-sm font-bold"
          >
            {es.audit.apply}
          </button>
          <Link
            href={`/w/${world.slug}/auditoria`}
            className="text-wiki-link text-xs hover:underline"
          >
            {es.audit.clear}
          </Link>
        </div>
        {pageTitle && (
          <p className="text-wiki-muted text-xs pane-sm:col-span-3">
            {es.audit.pageFilter(pageTitle)}
          </p>
        )}
      </form>

      {log.entries.length === 0 ? (
        <p className="border-wiki-border text-wiki-muted rounded-wiki border border-dashed p-6 text-center text-sm">
          {es.audit.empty}
        </p>
      ) : (
        <ol className="border-wiki-border bg-wiki-panel rounded-wiki divide-wiki-border divide-y border">
          {log.entries.map((entry) => {
            const changes = auditChanges(entry.oldRow, entry.newRow);
            return (
              <li key={entry.id} className="flex flex-col gap-1 p-3 text-sm">
                <p className="flex flex-wrap items-baseline gap-x-2">
                  <strong>{entry.actor ?? es.audit.system}</strong>
                  <span>
                    {es.audit.ops[entry.op] ?? entry.op} {auditTables[entry.table] ?? entry.table}
                  </span>
                  {entry.pageId && entry.pageTitle && (
                    <Link
                      href={linkWith({ page: entry.pageId })}
                      className="text-wiki-link hover:underline"
                    >
                      «{entry.pageTitle}»
                    </Link>
                  )}
                  <span className="text-wiki-muted ml-auto text-xs">
                    {es.audit.vias[entry.via] ?? entry.via}
                    {entry.agent && ` (${entry.agent})`} · {when.format(new Date(entry.at))}
                  </span>
                </p>
                {entry.op === "update" && changes.length > 0 && (
                  <ul className="text-wiki-muted flex flex-col gap-0.5 text-xs">
                    {changes.map((change) => (
                      <li key={change.field} className="break-words">
                        <code>{change.field}</code>: {change.before} → {change.after}
                      </li>
                    ))}
                  </ul>
                )}
              </li>
            );
          })}
        </ol>
      )}
      {log.hasMore && (
        <Link
          href={linkWith({ before: String(log.entries.at(-1)?.id ?? "") })}
          className="text-wiki-link self-start text-sm hover:underline"
        >
          {es.audit.more}
        </Link>
      )}
    </div>
  );
}
