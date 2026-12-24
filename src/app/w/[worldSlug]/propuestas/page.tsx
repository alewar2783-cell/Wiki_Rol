import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ProposalLines } from "@/components/agents/proposal-lines";
import { es } from "@/i18n/es";
import { esProposals as t, type ProposalResult } from "@/i18n/proposals";
import {
  changeLines,
  removesALot,
  reviewLines,
  type Proposal,
  type SheetChange,
} from "@/lib/agents/proposals";
import { pageHref } from "@/lib/page-path";
import { sheetPath } from "@/lib/sheet-path";
import {
  approveProposal,
  rejectProposal,
  undoAiChange,
  verifyAiChange,
} from "@/server/actions/proposals";
import { getAiSheetChanges, getMyProposals } from "@/server/queries/proposals";
import { getViewAs } from "@/server/queries/view-as";
import { getWorldContext } from "@/server/queries/worlds";

export const metadata: Metadata = { title: `${t.title} — ${es.app.name}` };

// Lo que propuso la IA de cada uno, para aprobarlo entero, en parte o nada (T10c, AI-03 y AI-04). El GM ve acá los cambios de IA
// que los jugadores aprobaron en sus fichas, después de lo que propuso la suya en la wiki (T10d). Se dibuja en el servidor, con formularios comunes: no le suma JavaScript a la app.
export default function ProposalsPage(props: PageProps<"/w/[worldSlug]/propuestas">) {
  return (
    <Suspense fallback={<p className="text-wiki-muted">{t.loading}</p>}>
      <Content params={props.params} searchParams={props.searchParams} />
    </Suspense>
  );
}

const date = new Intl.DateTimeFormat("es", { dateStyle: "medium", timeStyle: "short" });
const when = (iso: string) => date.format(new Date(iso));
const good = new Set<string>(["approved", "rejected", "undone", "verified"]);
const card = "border-wiki-border bg-wiki-panel rounded-wiki flex flex-col gap-3 border p-3 text-sm";
const button = "btn min-h-11";

async function Content({
  params,
  searchParams,
}: {
  params: Promise<{ worldSlug: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [{ worldSlug }, { r }] = await Promise.all([params, searchParams]);
  const world = await getWorldContext(worldSlug);
  if (!world || (await getViewAs(world))) notFound();
  const isGm = world.myRole === "gm";
  const [mine, changes] = await Promise.all([
    getMyProposals(world.id),
    isGm ? getAiSheetChanges(world.id) : [],
  ]);
  const pending = mine.filter((one) => one.status === "pending");
  const decided = mine.filter((one) => one.status !== "pending");
  const result =
    typeof r === "string" && Object.hasOwn(t.results, r) ? (r as ProposalResult) : null;

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-4">
      <h1 className="font-display text-wiki-title text-3xl font-bold">{t.title}</h1>
      <p className="text-wiki-muted text-sm">{isGm ? t.gm.pendingIntro : t.intro}</p>
      {result && (
        <p
          role={good.has(result) ? "status" : "alert"}
          className={`text-sm font-medium ${good.has(result) ? "text-wiki-success" : "text-wiki-danger"}`}
        >
          {t.results[result]}
        </p>
      )}
      {pending.length === 0 && <p className="text-wiki-muted">{t.empty}</p>}
      {pending.map((one) => (
        <Pending key={one.id} slug={world.slug} proposal={one} />
      ))}
      {changes.length > 0 && (
        <section className="flex flex-col gap-4">
          <div>
            <h2 className="text-wiki-title text-lg font-bold">{t.gm.title}</h2>
            <p className="text-wiki-muted text-sm">{t.gm.intro}</p>
          </div>
          {changes.map((one) => (
            <GmChange key={one.id} slug={world.slug} change={one} />
          ))}
        </section>
      )}
      {decided.length > 0 && (
        <section className="flex flex-col gap-2">
          <h2 className="text-wiki-title text-lg font-bold">{t.decided}</h2>
          <ul className="border-wiki-border divide-wiki-border rounded-wiki divide-y border">
            {decided.map((one) => (
              <Decided key={one.id} slug={world.slug} proposal={one} />
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

const Ids = ({ slug, id }: { slug: string; id: string }) => (
  <>
    <input type="hidden" name="slug" value={slug} />
    <input type="hidden" name="id" value={id} />
  </>
);

function Target({ slug, proposal }: { slug: string; proposal: Proposal }) {
  const { sheet_id: sheet, page_id: page, title } = proposal;
  // Una página nueva todavía no tiene adónde ir
  if (proposal.target === "wiki" && !page) {
    return <span className="font-bold break-words">{title ?? t.newPageTitle}</span>;
  }
  const href = sheet ? sheetPath(slug, sheet) : page ? pageHref(slug, page) : `/w/${slug}/diario`;
  return (
    <Link href={href} className="text-wiki-link font-bold break-words hover:underline">
      {title ?? "—"}
    </Link>
  );
}

function Pending({ slug, proposal }: { slug: string; proposal: Proposal }) {
  const lines = reviewLines(proposal);
  return (
    <form action={approveProposal} className={card} aria-labelledby={`p-${proposal.id}`}>
      <Ids slug={slug} id={proposal.id} />
      <div>
        <p className="text-wiki-accent text-xs font-bold">{t.pendingTag}</p>
        <h2 id={`p-${proposal.id}`} className="text-base">
          <Target slug={slug} proposal={proposal} />
        </h2>
        <p className="text-wiki-muted text-xs">
          {t.by(proposal.connection, when(proposal.created_at))}
        </p>
      </div>
      <div>
        <p className="text-wiki-muted text-xs">{t.summary}</p>
        <blockquote className="border-wiki-border border-l-2 pl-2 break-words whitespace-pre-wrap">
          {proposal.summary}
        </blockquote>
      </div>
      {proposal.players_read && (
        <p role="note" className="text-wiki-warning font-bold">
          {t.playersRead}
        </p>
      )}
      {removesALot(lines) && (
        <p role="note" className="text-wiki-warning font-bold">
          {t.bigRemoval}
        </p>
      )}
      <div>
        <p className="font-bold">{t.changes}</p>
        <ProposalLines lines={lines} choose />
      </div>
      <p className="text-wiki-muted text-xs">{t.privacy[proposal.target]}</p>
      <div className="flex flex-wrap gap-2">
        {lines.some((one) => !one.blocked) && (
          <button type="submit" className={`${button} btn-primary`}>
            {t.approve}
          </button>
        )}
        <button type="submit" formAction={rejectProposal} className={button}>
          {t.reject}
        </button>
      </div>
    </form>
  );
}

function Decided({ slug, proposal }: { slug: string; proposal: Proposal }) {
  const { status, undoable, undone, verified, target } = proposal;
  const applied = status !== "rejected";
  const state = [
    status !== "pending" && t.status[status],
    undone ? t.undone : verified && t.verified,
  ].filter(Boolean);
  return (
    <li className="flex flex-wrap items-center justify-between gap-2 p-3 text-sm">
      <div className="min-w-0 flex-1">
        <Target slug={slug} proposal={proposal} />
        <p className="break-words">{proposal.summary}</p>
        <p className="text-wiki-muted text-xs">
          {state.join(" · ")} · {when(proposal.reviewed_at ?? proposal.created_at)}
        </p>
      </div>
      {applied && target === "sheet" && undoable && (
        <form action={undoAiChange}>
          <Ids slug={slug} id={proposal.id} />
          <button type="submit" className={button}>
            {t.undo}
          </button>
        </form>
      )}
    </li>
  );
}

function GmChange({ slug, change }: { slug: string; change: SheetChange }) {
  const lines = changeLines(change);
  return (
    <article className={card} aria-labelledby={`p-${change.id}`}>
      <div>
        <h2 id={`p-${change.id}`} className="text-base">
          <Link
            href={sheetPath(slug, change.sheet_id)}
            className="text-wiki-link font-bold break-words hover:underline"
          >
            {change.title}
          </Link>
        </h2>
        <p className="text-wiki-muted text-xs">
          {t.by(change.connection, when(change.reviewed_at))}
          {(change.undone || change.verified) && ` · ${change.undone ? t.undone : t.verified}`}
        </p>
      </div>
      {lines.length > 0 ? (
        <ProposalLines lines={lines} />
      ) : (
        <p className="text-wiki-muted">{t.gm.unavailable}</p>
      )}
      {!change.undone && (
        <form className="flex flex-wrap items-center gap-2">
          <Ids slug={slug} id={change.id} />
          {!change.verified && (
            <button type="submit" formAction={verifyAiChange} className={button}>
              {t.gm.verify}
            </button>
          )}
          {change.undoable ? (
            <button type="submit" formAction={undoAiChange} className={button}>
              {t.undo}
            </button>
          ) : (
            lines.length > 0 && <p className="text-wiki-muted text-xs">{t.undoWait}</p>
          )}
        </form>
      )}
    </article>
  );
}
