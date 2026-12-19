import { ChatTeardropTextIcon } from "@/components/icons/chat-teardrop-text";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { WithdrawButton } from "@/components/requests/withdraw-button";
import { es } from "@/i18n/es";
import {
  getGmRequests,
  getMyRequests,
  MAX_PENDING_REQUESTS,
  type RequestStatus,
} from "@/server/queries/requests";
import { getWorldContext } from "@/server/queries/worlds";
import { pageHref } from "@/lib/page-path";

export const metadata: Metadata = { title: `${es.nav.requests} — ${es.app.name}` };

// "Mis solicitudes" (F6.3, REQ-05): el estado de lo que he pedido. Solo las mías (K-04), y de
// cada una lo que hoy puedo ver: una página que el GM ocultó después sale como "???".
// Para el GM, la bandeja con las de todos (F6.4, REQ-02).
export default function MyRequestsPage(props: PageProps<"/w/[worldSlug]/solicitudes">) {
  return (
    <Suspense fallback={<p className="text-wiki-muted">{es.panel.loading}</p>}>
      <RequestsContent params={props.params} />
    </Suspense>
  );
}

const statusClass: Record<RequestStatus, string> = {
  pending: "border-wiki-border text-wiki-muted",
  approved: "border-wiki-success text-wiki-success",
  partially_approved: "border-[var(--vis-custom)] text-[var(--vis-custom)]",
  rejected: "border-wiki-danger text-wiki-danger",
};

async function RequestsContent({ params }: { params: Promise<{ worldSlug: string }> }) {
  const { worldSlug } = await params;
  const world = await getWorldContext(worldSlug);
  if (!world) notFound();
  const isGm = world.myRole === "gm";
  if (isGm) return <GmInbox worldId={world.id} worldSlug={world.slug} />;
  const requests = await getMyRequests(world.id);
  const pending = requests.filter((request) => request.status === "pending").length;
  const date = new Intl.DateTimeFormat("es", { dateStyle: "medium", timeStyle: "short" });

  return (
    <div className="mx-auto flex max-w-[var(--canvas-max-width)] flex-col gap-4">
      <h1 className="font-display text-wiki-accent flex items-center gap-3 text-3xl font-bold">
        <ChatTeardropTextIcon size={28} /> {es.requests.mine}
      </h1>
      <p className="text-wiki-muted text-sm">
        {es.requests.pendingCount(pending, MAX_PENDING_REQUESTS)}
      </p>
      {requests.length === 0 && <p className="text-wiki-muted">{es.requests.empty}</p>}
      <ul className="flex flex-col gap-3">
        {requests.map((request) => (
          <li
            key={request.id}
            aria-label={request.page?.title ?? es.requests.hiddenPage}
            className="border-wiki-border bg-wiki-panel rounded-wiki flex flex-col gap-2 border p-3 text-sm"
          >
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`rounded-full border px-2 py-0.5 text-xs ${statusClass[request.status]}`}
              >
                {es.requests.status[request.status]}
              </span>
              {request.page ? (
                <Link
                  href={pageHref(world.slug, request.page.id, request.page.title)}
                  className="text-wiki-link font-bold hover:underline"
                >
                  {request.page.title}
                </Link>
              ) : (
                <span className="font-bold">{es.requests.hiddenPage}</span>
              )}
              <span className="text-wiki-muted text-xs">
                {es.requests.as(request.participationLabel)} ·{" "}
                {date.format(new Date(request.createdAt))}
              </span>
              {request.status === "pending" && (
                <span className="ml-auto">
                  <WithdrawButton worldSlug={world.slug} requestId={request.id} />
                </span>
              )}
            </div>
            {request.sourceEvent && (
              <p className="text-wiki-muted break-words">
                {es.requests.fromTimeline(request.sourceEvent)}
              </p>
            )}
            {request.sourceQuest && (
              <p className="text-wiki-muted break-words">
                {es.requests.fromQuest(request.sourceQuest)}
              </p>
            )}
            {request.sourceSnippet && (
              <blockquote className="border-wiki-accent text-wiki-muted border-l-2 pl-2 italic">
                {request.sourceSnippet}
              </blockquote>
            )}
            <p>
              <span className="text-wiki-muted">{es.requests.yourReason}</span> {request.message}
            </p>
            {request.evidence.length > 0 && (
              <p className="text-xs">
                <span className="text-wiki-muted">{es.requests.evidenceList}</span>{" "}
                {request.evidence.map((entry, index) => (
                  <span key={entry.id}>
                    {index > 0 && ", "}
                    <Link
                      href={pageHref(world.slug, entry.id, entry.title)}
                      className="text-wiki-link hover:underline"
                    >
                      {entry.title}
                    </Link>
                  </span>
                ))}
              </p>
            )}
            {request.gmMessage && (
              <p>
                <span className="text-wiki-muted">{es.requests.gmReply}</span> {request.gmMessage}
              </p>
            )}
          </li>
        ))}
      </ul>
      {!world.activeParticipationId && (
        <p className="text-wiki-warning text-sm">{es.requests.noActive}</p>
      )}
    </div>
  );
}

const statusBadge = (status: RequestStatus) => (
  <span className={`rounded-full border px-2 py-0.5 text-xs ${statusClass[status]}`}>
    {es.requests.status[status]}
  </span>
);

/** La bandeja del GM: todas las solicitudes del mundo, las pendientes primero (F6.4). */
async function GmInbox({ worldId, worldSlug }: { worldId: string; worldSlug: string }) {
  const requests = await getGmRequests(worldId);
  const pending = requests.filter((request) => request.status === "pending").length;
  const date = new Intl.DateTimeFormat("es", { dateStyle: "medium", timeStyle: "short" });
  return (
    <div className="mx-auto flex max-w-[var(--canvas-max-width)] flex-col gap-4">
      <h1 className="font-display text-wiki-accent flex items-center gap-3 text-3xl font-bold">
        <ChatTeardropTextIcon size={28} /> {es.requests.inbox}
      </h1>
      <p className="text-wiki-muted text-sm">{es.requests.inboxPending(pending)}</p>
      {requests.length === 0 && <p className="text-wiki-muted">{es.requests.inboxEmpty}</p>}
      <ul className="flex flex-col gap-2">
        {requests.map((request) => (
          <li key={request.id}>
            <Link
              href={`/w/${worldSlug}/solicitudes/${request.id}`}
              aria-label={`${es.requests.review}: ${request.participationLabel} · ${request.page.title}`}
              className={`border-wiki-border bg-wiki-panel hover:border-wiki-accent rounded-wiki flex flex-col gap-1 border p-3 text-sm ${
                request.status === "pending" ? "" : "opacity-70"
              }`}
            >
              <span className="flex flex-wrap items-center gap-2">
                {statusBadge(request.status)}
                <span className="font-bold">{request.page.title}</span>
                <span className="text-wiki-muted text-xs">
                  {request.participationLabel}
                  {request.playerName ? ` (${request.playerName})` : ""} ·{" "}
                  {date.format(new Date(request.createdAt))}
                </span>
              </span>
              {request.sourceEvent && (
                <span className="text-wiki-muted text-xs break-words">
                  {es.requests.fromTimeline(request.sourceEvent)}
                </span>
              )}
              {request.sourceQuest && (
                <span className="text-wiki-muted text-xs break-words">
                  {es.requests.fromQuest(request.sourceQuest)}
                </span>
              )}
              <span className="text-wiki-muted line-clamp-2">{request.message}</span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
