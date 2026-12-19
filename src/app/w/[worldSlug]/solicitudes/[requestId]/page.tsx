import { ChatTeardropTextIcon } from "@/components/icons/chat-teardrop-text";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ReviewForm } from "@/components/requests/review-form";
import { es } from "@/i18n/es";
import { getRequestReview, getRequestSource } from "@/server/queries/requests";
import { getWorldContext } from "@/server/queries/worlds";
import { pageHref } from "@/lib/page-path";

export const metadata: Metadata = { title: `${es.requests.inbox} — ${es.app.name}` };

// Revisar una solicitud (F6.4, REQ-02): solo el GM. La página entera, marcando lo que ese
// personaje aún no ve, y qué revelar (todo, una parte) y a quién, o rechazarla.
export default function RequestReviewPage(
  props: PageProps<"/w/[worldSlug]/solicitudes/[requestId]">,
) {
  return (
    <Suspense fallback={<p className="text-wiki-muted">{es.panel.loading}</p>}>
      <ReviewContent params={props.params} />
    </Suspense>
  );
}

async function ReviewContent({
  params,
}: {
  params: Promise<{ worldSlug: string; requestId: string }>;
}) {
  const { worldSlug, requestId } = await params;
  const world = await getWorldContext(worldSlug);
  // Un jugador (o una solicitud de otro mundo) recibe lo mismo que si no existiera
  if (!world || world.myRole !== "gm") notFound();
  const [review, source] = await Promise.all([
    getRequestReview(requestId),
    getRequestSource(requestId),
  ]);
  if (!review) notFound();
  const { request, page } = review;
  const who = request.participationLabel;
  const date = new Intl.DateTimeFormat("es", { dateStyle: "medium", timeStyle: "short" });
  // F6.5: se pidió desde un "???" de otra página (REQ-08: el GM ve el enlace real)
  const block = source && "pageId" in source ? source : null;
  const fromElsewhere = block && block.pageId !== page.id;
  const target = request.targetBlockId
    ? review.blocks.find((block) => block.id === request.targetBlockId)
    : undefined;

  return (
    <div className="mx-auto flex max-w-[var(--canvas-max-width)] flex-col gap-4">
      <Link href={`/w/${world.slug}/solicitudes`} className="text-wiki-muted text-sm">
        ← {es.requests.inbox}
      </Link>
      <h1 className="font-display text-wiki-accent flex items-center gap-3 text-3xl font-bold">
        <ChatTeardropTextIcon size={28} /> {es.requests.reviewTitle(who)}
      </h1>
      <section className="border-wiki-border bg-wiki-panel rounded-wiki flex flex-col gap-2 border p-3 text-sm">
        <p className="text-wiki-muted text-xs">
          {request.playerName ? `${request.playerName} · ` : ""}
          {date.format(new Date(request.createdAt))}
        </p>
        <p>
          <span className="text-wiki-muted">{es.requests.page}:</span>{" "}
          <Link
            href={pageHref(world.slug, page.id, page.title)}
            className="text-wiki-link font-bold"
          >
            {page.title}
          </Link>
        </p>
        {target && (
          <p>
            <span className="text-wiki-muted">{es.requests.targetBlock}</span>{" "}
            <Link
              href={`${pageHref(world.slug, page.id, page.title)}#b-${target.id}`}
              className="text-wiki-link"
            >
              {target.text || page.title}
            </Link>
          </p>
        )}
        {source && "eventTitle" in source && (
          <p className="break-words">{es.requests.fromTimeline(source.eventTitle)}</p>
        )}
        {source && "questTitle" in source && (
          <p className="break-words">{es.requests.fromQuest(source.questTitle)}</p>
        )}
        {block && (
          <div>
            <p className="text-wiki-muted">
              {fromElsewhere ? (
                <>
                  {es.requests.askedFromUnknown}{" "}
                  <Link href={pageHref(world.slug, block.pageId)} className="text-wiki-link">
                    {block.pageTitle}
                  </Link>
                  :
                </>
              ) : (
                es.requests.askedAbout
              )}
            </p>
            <blockquote className="border-wiki-accent border-l-2 pl-2 italic">
              {block.text}
            </blockquote>
          </div>
        )}
        <p>
          <span className="text-wiki-muted">{es.requests.theirReason}</span> {request.message}
        </p>
        {request.evidence.length > 0 && (
          <p>
            <span className="text-wiki-muted">{es.requests.evidenceList}</span>{" "}
            {request.evidence.map((entry, index) => (
              <span key={entry.id}>
                {index > 0 && ", "}
                <Link href={pageHref(world.slug, entry.id, entry.title)} className="text-wiki-link">
                  {entry.title}
                </Link>
              </span>
            ))}
          </p>
        )}
      </section>
      {request.status === "pending" ? (
        <ReviewForm worldSlug={world.slug} review={review} />
      ) : (
        <section className="border-wiki-border rounded-wiki flex flex-col gap-1 border p-3 text-sm">
          <p className="font-bold">{es.requests.resolvedAs(es.requests.status[request.status])}</p>
          {request.resolvedAt && (
            <p className="text-wiki-muted text-xs">{date.format(new Date(request.resolvedAt))}</p>
          )}
          {request.gmMessage && (
            <p>
              <span className="text-wiki-muted">{es.requests.gmReply}</span> {request.gmMessage}
            </p>
          )}
        </section>
      )}
    </div>
  );
}
