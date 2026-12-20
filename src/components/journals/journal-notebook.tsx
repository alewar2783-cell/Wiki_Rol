import { ArrowSquareOutIcon } from "@/components/icons/arrow-square-out";
import { NotePencilIcon } from "@/components/icons/note-pencil";
import Link from "next/link";
import { BlockEditor } from "@/components/editor/block-editor";
import { BlockView } from "@/components/editor/block-view";
import {
  NewSectionForm,
  QuickNote,
  ShareSection,
  SharingBadge,
  type CompanionOption,
} from "@/components/journals/journal-forms";
import { Notebook, type NotebookEntry } from "@/components/journals/notebook";
import { es } from "@/i18n/es";
import { dayOf, extractTags } from "@/lib/journal-groups";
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
const dateFormat = new Intl.DateTimeFormat("es", { dateStyle: "long" });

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
  /** Cambia tras una nota rápida: el editor vuelve a empezar con la nota dentro. */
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

  const entries: NotebookEntry[] = sections.map((section, index) => {
    const blocks = blocksBySection[index] ?? [];
    const editing = section.id === editingId;
    const sectionHref = pageHref(worldSlug, section.id, section.title);
    const shared = section.sharedWith ?? [];
    return {
      id: section.id,
      title: section.title,
      meta: [dateFormat.format(new Date(section.createdAt)), section.sessionTitle]
        .filter(Boolean)
        .join(" · "),
      badge:
        section.sharedWith !== null ? (
          <SharingBadge names={shared.map((id) => names[id] ?? "—")} />
        ) : undefined,
      // (con keys: llegan del servidor como una lista)
      tools: (
        <>
          {writer &&
            (editing ? (
              <span key="write" className="text-wiki-accent flex items-center gap-1 text-xs">
                <NotePencilIcon size={12} aria-hidden /> {es.journals.writingHere}
              </span>
            ) : (
              <Link
                key="write"
                href={`?s=${section.id}#s-${section.id}`}
                scroll={false}
                className="text-wiki-link flex items-center gap-1 text-xs hover:underline"
              >
                <NotePencilIcon size={12} aria-hidden /> {es.journals.writeHere}
              </Link>
            ))}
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
            className="text-wiki-link flex items-center gap-1 text-xs hover:underline"
          >
            <ArrowSquareOutIcon size={12} aria-hidden /> {es.journals.openAlone}
          </Link>
        </>
      ),
      searchText: blocksText(blocks),
      day: dayOf(section.createdAt),
      session: section.sessionTitle ?? null,
      tags: extractTags(`${section.title} ${blocksText(blocks)}`),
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
        <BlockView blocks={blocks} images={images} worldSlug={worldSlug} />
      ),
    };
  });

  return (
    <div className="flex flex-col gap-4">
      {sections.length === 0 ? (
        <p className="text-wiki-muted">
          {writer ? es.journals.notebookEmpty : es.journals.notebookEmptyOther}
        </p>
      ) : (
        <Notebook key={`${openId ?? ""}:${stamp ?? ""}`} entries={entries} initialOpenId={openId} />
      )}
      {writer && (
        <>
          <QuickNote worldSlug={worldSlug} participationId={participationId} />
          <NewSectionForm
            worldSlug={worldSlug}
            participationId={participationId}
            folderId={folderId}
          />
        </>
      )}
    </div>
  );
}
