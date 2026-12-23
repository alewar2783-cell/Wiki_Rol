import { ArrowSquareOutIcon } from "@/components/icons/arrow-square-out";
import Link from "next/link";
import type { ReactNode } from "react";
import { BlockEditor } from "@/components/pages/lazy-tools";
import { BlockView } from "@/components/editor/block-view";
import { SectionDayFold } from "@/components/journals/day-fold";
import { NewChapterForm } from "@/components/journals/day-tools";
import {
  NewSectionForm,
  Notebook,
  QuickNote,
  ShareSection,
  SharingBadge,
} from "@/components/pages/lazy-blocks";
import type { CompanionOption } from "@/components/journals/journal-forms";
import type { NotebookEntry } from "@/components/journals/notebook";
import type { NotebookWriter } from "@/components/journals/notebook-context";
import { es } from "@/i18n/es";
import { analyzeSection, nextChapterNumber, nextDayNumber } from "@/lib/journal-days";
import { dateLabel, extractTags } from "@/lib/journal-groups";
import { pageHref } from "@/lib/page-path";
import { getImageUrls, imageAssetIds } from "@/server/queries/assets";
import { getPageBlocks, type BlockNode } from "@/server/queries/blocks";
import {
  getJournalCompanions,
  getNotebook,
  getParticipationNames,
} from "@/server/queries/journals";

// El cuaderno de un diario (FP.5): la carpeta del diario muestra todas sus secciones en orden.
// Su autor escribe en una a la vez (la última escrita, o la que elija); las demás se leen.

const emptyAudiences = { campaigns: [], playthroughs: [], characters: [], participations: [] };
/** Los párrafos vacíos no son contenido. */
const hasContent = (block: BlockNode) =>
  block.type !== "paragraph" || block.children.length > 0 || blocksText([block]).trim() !== "";

/** El texto de los bloques, para buscar en el cuaderno sin ir al servidor. */
function plainText(value: unknown): string[] {
  if (Array.isArray(value)) return value.flatMap(plainText);
  if (!value || typeof value !== "object") return [];
  return Object.entries(value).flatMap(([key, inner]) =>
    key === "text" && typeof inner === "string" ? [inner] : plainText(inner),
  );
}

function blocksText(blocks: BlockNode[]): string {
  return blocks
    .flatMap((block) => [...plainText(block.content), blocksText(block.children)])
    .join(" ");
}

export async function JournalNotebook({
  worldId,
  worldSlug,
  folderId,
  participationId,
  writer,
  isGm,
  viewAs,
  selected,
  day = null,
  stamp,
}: {
  worldId: string;
  worldSlug: string;
  folderId: string;
  participationId: string;
  /** Es su autor (sin "Ver como…"): escribe, comparte y anota. */
  writer: boolean;
  isGm: boolean;
  /** "Ver como…" (ROLE-08): solo lo que ese personaje leería. */
  viewAs: string | null;
  /** La sección elegida (?s=…), si no la última escrita. */
  selected: string | null;
  /** El día que hay que desplegar (?d=sección:día). */
  day?: string | null;
  /** Cambia tras una nota rápida o mover un día: el editor vuelve a empezar con lo guardado. */
  stamp: string | null;
}) {
  const all = await getNotebook(folderId);
  // El GM ve todo; como otro personaje, solo lo de ese personaje o lo compartido con él
  const sections = viewAs
    ? all.filter(
        (section) => viewAs === participationId || (section.sharedWith ?? []).includes(viewAs),
      )
    : all;
  const [blocksBySection, companions, gmNames] = await Promise.all([
    Promise.all(sections.map((section) => getPageBlocks(section.id, viewAs))),
    writer ? getJournalCompanions(participationId) : Promise.resolve([]),
    isGm
      ? getParticipationNames([...new Set(sections.flatMap((section) => section.sharedWith ?? []))])
      : Promise.resolve({} as Record<string, string>),
  ]);
  const images = await getImageUrls(blocksBySection.flatMap((blocks) => imageAssetIds(blocks)));
  const names: Record<string, string> = writer
    ? Object.fromEntries(companions.map((c) => [c.participationId, c.characterName]))
    : gmNames;
  const companionOptions: CompanionOption[] = companions.map((companion) => ({
    participationId: companion.participationId,
    label: companion.playerName
      ? `${companion.characterName} (${companion.playerName})`
      : companion.characterName,
  }));

  // Abre por lo último escrito (o por la sección elegida)
  const lastWritten = sections.reduce<(typeof sections)[number] | null>(
    // (a igualdad, la que va después)
    (latest, section) =>
      !latest || section.lastWrittenAt >= latest.lastWrittenAt ? section : latest,
    null,
  );
  const openId =
    selected && sections.some((section) => section.id === selected)
      ? selected
      : (lastWritten?.id ?? null);
  const editingId = writer ? openId : null;

  // Sin «writer», nadie escribe: solo se lee
  const read = (blocks: BlockNode[]) => (
    <BlockView blocks={blocks} images={images} worldSlug={worldSlug} />
  );
  const entries: NotebookEntry[] = sections.map((section, index) => {
    const blocks = blocksBySection[index] ?? [];
    const editing = section.id === editingId;
    const sectionHref = pageHref(worldSlug, section.id, section.title);
    const shared = section.sharedWith ?? [];
    const analyzed = analyzeSection(section.title, blocks);

    // Cada día y cada tramo se dibuja una vez y se reusa en todas las vistas
    const days: NotebookEntry["days"] = [];
    const restBlocks: BlockNode[] = [];
    const restViews: ReactNode[] = [];
    const parts = analyzed.segments.map((segment) => {
      if (segment.kind === "rest") {
        const view = <div key={segment.blocks[0]!.id}>{read(segment.blocks)}</div>;
        if (segment.blocks.some(hasContent)) {
          restBlocks.push(...segment.blocks);
          restViews.push(view);
        }
        return view;
      }
      const body = segment.body.some(hasContent) ? (
        read(segment.body)
      ) : (
        <p className="text-wiki-muted text-sm">{es.journals.emptyDay}</p>
      );
      const searchText = blocksText(segment.blocks);
      days.push({
        dayKey: segment.key,
        title: segment.title,
        number: segment.number,
        searchText,
        body,
      });
      return analyzed.isDay ? (
        <div key={segment.key}>{body}</div>
      ) : (
        <SectionDayFold
          key={segment.key}
          sectionId={section.id}
          dayKey={segment.key}
          title={segment.title}
          searchText={searchText}
        >
          {body}
        </SectionDayFold>
      );
    });
    const readBody = blocks.length === 0 ? read(blocks) : <>{parts}</>;
    const text = blocksText(blocks);

    return {
      id: section.id,
      title: section.title,
      meta: [dateLabel(section.createdAt), section.sessionTitle].filter(Boolean).join(" · "),
      badge:
        section.sharedWith !== null ? (
          <SharingBadge names={shared.map((id) => names[id] ?? "—")} />
        ) : undefined,
      // (con keys: llegan del servidor como una lista)
      tools: (
        <>
          {writer && (
            <ShareSection
              key={`share:${shared.join(",")}`}
              worldSlug={worldSlug}
              pageId={section.id}
              companions={companionOptions}
              sharedWith={shared}
            />
          )}
          <Link
            key="alone"
            href={sectionHref}
            className="text-wiki-link flex min-h-7 items-center gap-1 text-xs hover:underline pointer-coarse:min-h-11"
          >
            <ArrowSquareOutIcon size={12} aria-hidden /> {es.journals.openAlone}
          </Link>
        </>
      ),
      searchText: text,
      session: section.sessionTitle ?? null,
      tags: extractTags(`${section.title} ${text}`),
      dateLabel: dateLabel(section.createdAt),
      isNote: section.title.startsWith(es.journals.noteTitle("").trim()),
      isChapter: analyzed.isChapter,
      isDay: analyzed.isDay,
      days,
      rest: restViews.length > 0 ? <>{restViews}</> : null,
      restText: blocksText(restBlocks),
      body: editing ? (
        <BlockEditor
          key={`${section.id}:${stamp ?? ""}`}
          worldId={worldId}
          worldSlug={worldSlug}
          pageId={section.id}
          initialBlocks={blocks}
          initialImages={images}
          audiences={emptyAudiences}
          hasUnsaved={false}
          playerMode
          privateBlocks
        />
      ) : (
        readBody
      ),
      readBody,
    };
  });

  const notebookWriter: NotebookWriter | null = writer
    ? {
        worldSlug,
        folderId,
        editingId,
        sections: sections.map((section, index) => ({
          id: section.id,
          title: section.title,
          isChapter: entries[index]!.isChapter,
          readers: (section.sharedWith ?? []).map((id) => names[id] ?? "—"),
        })),
        nextDay: nextDayNumber(entries.flatMap((entry) => entry.days.map((one) => one.number))),
      }
    : null;
  const nextChapter = nextChapterNumber(
    entries.filter((entry) => entry.isChapter).map((entry) => entry.title),
  );

  return (
    <div className="flex flex-col gap-4">
      {sections.length === 0 ? (
        <p className="text-wiki-muted">
          {writer ? es.journals.notebookEmpty : es.journals.notebookEmptyOther}
        </p>
      ) : (
        <Notebook
          key={`${openId ?? ""}:${stamp ?? ""}`}
          entries={entries}
          initialOpenId={openId}
          initialDay={day}
          selected={selected}
          writer={notebookWriter}
        />
      )}
      {writer && (
        <>
          <QuickNote worldSlug={worldSlug} participationId={participationId} />
          <NewSectionForm
            worldSlug={worldSlug}
            participationId={participationId}
            folderId={folderId}
          />
          <NewChapterForm
            worldSlug={worldSlug}
            participationId={participationId}
            nextNumber={nextChapter}
          />
        </>
      )}
    </div>
  );
}
