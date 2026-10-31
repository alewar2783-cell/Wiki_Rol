import { MessageCircleQuestion } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { WithdrawButton } from "@/components/requests/withdraw-button";
import { es } from "@/i18n/es";
import { getMyRequests, MAX_PENDING_REQUESTS, type RequestStatus } from "@/server/queries/requests";
import { getWorldContext } from "@/server/queries/worlds";

export const metadata: Metadata = { title: `${es.requests.mine} — ${es.app.name}` };

// "Mis solicitudes" (F6.3, REQ-05): el estado de lo que he pedido. Solo las mías (K-04), y de
// cada una lo que hoy puedo ver: una página que el GM ocultó después sale como "???".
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
  const requests = isGm ? [] : await getMyRequests(world.id);
  const pending = requests.filter((request) => request.status === "pending").length;
  const date = new Intl.DateTimeFormat("es", { dateStyle: "medium", timeStyle: "short" });

  return (
    <div className="mx-auto flex max-w-[var(--canvas-max-width)] flex-col gap-4">
      <h1 className="font-display text-wiki-accent flex items-center gap-3 text-3xl font-bold">
        <MessageCircleQuestion size={28} /> {es.requests.mine}
      </h1>
      {isGm ? (
        <p className="text-wiki-muted">{es.requests.gmSoon}</p>
      ) : (
        <>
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
                      href={`/w/${world.slug}/p/${request.page.id}`}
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
                {request.sourceSnippet && (
                  <blockquote className="border-wiki-accent text-wiki-muted border-l-2 pl-2 italic">
                    {request.sourceSnippet}
                  </blockquote>
                )}
                <p>
                  <span className="text-wiki-muted">{es.requests.yourReason}</span>{" "}
                  {request.message}
                </p>
                {request.evidence.length > 0 && (
                  <p className="text-xs">
                    <span className="text-wiki-muted">{es.requests.evidenceList}</span>{" "}
                    {request.evidence.map((entry, index) => (
                      <span key={entry.id}>
                        {index > 0 && ", "}
                        <Link
                          href={`/w/${world.slug}/p/${entry.id}`}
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
                    <span className="text-wiki-muted">{es.requests.gmReply}</span>{" "}
                    {request.gmMessage}
                  </p>
                )}
              </li>
            ))}
          </ul>
          {!world.activeParticipationId && (
            <p className="text-wiki-warning text-sm">{es.requests.noActive}</p>
          )}
        </>
      )}
    </div>
  );
}
