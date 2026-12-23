"use client";

import Link from "next/link";
import { generateKeyBetween } from "fractional-indexing";
import { useMemo, useRef, useState } from "react";
import { es } from "@/i18n/es";
import { guessNature } from "@/lib/sheets/ability-nature";
import { compressImage } from "@/lib/images/compress-to-webp";
import { prepareMove, type PreparedMove } from "@/lib/notion-import/batches";
import { describeReview, formatBytes, PHOTO_LIMIT } from "@/lib/notion-import/describe";
import {
  buildMapFile,
  type MapAnswer,
  parseMapAnswer,
  withoutDiscarded,
} from "@/lib/notion-import/map";
import { buildPlan } from "@/lib/notion-import/plan";
import { fichaText } from "@/lib/notion-import/text";
import type { Entry } from "@/lib/notion-import/types";
import { buildNotionSheetPlan } from "@/lib/notion-import/sheet";
import { readFolder, readZip } from "@/lib/notion-import/read";
import { buildObsidianPlan, noticeContent } from "@/lib/obsidian-import/vault";
import { pageHref } from "@/lib/page-path";
import {
  addAbilityCategory,
  createAbility,
  deleteAbility,
  setAbilityNature,
  updateAbility,
} from "@/server/actions/abilities";
import {
  createSheetItem,
  deleteSheetItem,
  ensureItemPage,
  setSheetItemEquipped,
  updateSheetItem,
} from "@/server/actions/inventory";
import { applyBlockOps } from "@/server/actions/blocks";
import { loadReminders, saveReminders } from "@/server/actions/sheet-prefs";
import { connect, createBoard, deleteBoard, place } from "@/server/actions/boards";
import {
  findMovePagesForImages,
  importNotionBatch,
  listNotionImports,
  type NotionImportItem,
  undoNotionImport,
  uploadNotionPhoto,
} from "@/server/actions/notion-import";

// «Traer mis páginas de Notion»: ver qué va a pasar, subir las fotos, traer las páginas por partes y
// deshacer. Es la misma pantalla de importar la ficha: aquí solo cambia lo que se hace con el archivo.

const notionT = es.notionImport;
const button =
  "border-wiki-border rounded-wiki hover:bg-wiki-hover flex min-h-11 items-center justify-center gap-2 border px-3 text-sm disabled:opacity-50";
const primary = `${button} bg-wiki-accent border-wiki-accent text-white`;
const MAX_PAGES = 2000;
const MAIN_SIDE = 1600;
const THUMB_SIDE = 320;

const MIME_BY_EXT: Record<string, string> = {
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  gif: "image/gif",
  webp: "image/webp",
  avif: "image/avif",
  bmp: "image/bmp",
};

type Phase =
  | { name: "preview" }
  | { name: "running"; text: string }
  | { name: "stopped"; error: string }
  | {
      name: "done";
      pages: number;
      moveId: string;
      items: number;
      abilities: number;
      itemsFailed: number;
      boards: number;
      boardsFailed: number;
    }
  | { name: "images"; added: number; pages: number; skipped: number; notFound: number };
const OPS_PER_CALL = 150;

/** Las partes de una mudanza, juntas, de la más nueva a la más vieja. */
function moves(items: NotionImportItem[]) {
  const byMove = new Map<string, NotionImportItem[]>();
  for (const item of items) byMove.set(item.moveId, [...(byMove.get(item.moveId) ?? []), item]);
  return [...byMove.entries()].map(([moveId, parts]) => {
    const sorted = [...parts].sort((a, b) => b.seq - a.seq);
    const live = sorted.filter((p) => !p.undone);
    return {
      moveId,
      title: sorted[0]!.title,
      createdAt: sorted[sorted.length - 1]!.createdAt,
      pages: parts.reduce((n, p) => n + p.pages, 0),
      live,
    };
  });
}

export function NotionImport({
  worldSlug,
  worldId,
  sheetId,
  entries,
  source = "notion",
  initialItems,
  onClose,
  onSheet,
  imagesOnly = false,
}: {
  worldSlug: string;
  worldId: string;
  sheetId: string;
  /** null = solo se muestra lo ya traído. */
  entries: Entry[] | null;
  /** De dónde viene lo que se sube: la pantalla lo reconoce sola. */
  source?: "notion" | "obsidian";
  initialItems: NotionImportItem[];
  onClose: () => void;
  /** Obsidian: pasa el archivo de la ficha a la pantalla de importar la ficha (que muestra qué cambia). */
  onSheet?: (file: Record<string, unknown>) => void;
  /** Llegó por «Traer imágenes que faltan»: solo se ofrece sumar las imágenes a lo ya traído. */
  imagesOnly?: boolean;
}) {
  const obsidian = source === "obsidian";
  // Lo propio de Obsidian cambia solo unos textos; el resto es lo mismo
  const t = useMemo(() => (obsidian ? { ...notionT, ...notionT.obsidian } : notionT), [obsidian]);
  const reviewTexts = obsidian ? notionT.obsidian.review : undefined;
  // Las dos herramientas arman lo mismo: páginas, objetos y el archivo de la ficha
  // Obsidian guarda las imágenes en otra carpeta (adjuntos): se puede sumar al elegirla
  const [attachments, setAttachments] = useState<Entry[]>([]);
  const [attachmentsError, setAttachmentsError] = useState(false);
  // Si se sube la bóveda entera: cuál de sus carpetas se trae
  const [only, setOnly] = useState("");
  const built = useMemo(() => {
    if (!entries) return null;
    return obsidian
      ? buildObsidianPlan(entries, {
          sheetId,
          attachments,
          only,
          imagesHref: `/w/${worldSlug}/fichas/${sheetId}/importar?imagenes=1`,
        })
      : buildNotionSheetPlan(buildPlan(entries), sheetId);
  }, [entries, obsidian, sheetId, attachments, only, worldSlug]);
  const basePlan = built?.plan ?? null;
  const templateRows = built && "templateRows" in built ? Number(built.templateRows) : 0;
  // Los textos de la ficha y los objetos: los de Obsidian o los de Notion (mismas claves)
  const o = obsidian ? notionT.obsidian : notionT.notion;
  const objects = built?.items ?? [];
  const abilities = built?.abilities ?? [];
  const createdAbilities = useRef<string[]>([]);
  const abilitiesSent = useRef(0);
  const createdItems = useRef<string[]>([]);
  const itemsSent = useRef(0);
  const itemsFailed = useRef(0);
  const createdBoards = useRef<string[]>([]);
  const boardsSent = useRef(0);
  const boardsFailed = useRef(0);
  const [removedItems, setRemovedItems] = useState(false);
  const [remindersFailed, setRemindersFailed] = useState(false);
  const [answer, setAnswer] = useState<MapAnswer | null>(null);
  const [mapText, setMapText] = useState("");
  const [mapError, setMapError] = useState<string | null>(null);
  const [copied, setCopied] = useState<"map" | "ficha" | "failed" | null>(null);
  // Lo que la persona dejó fuera con la ayuda de su IA (se cuenta, no se esconde)
  const { plan, removed } = useMemo(
    () =>
      basePlan && answer
        ? withoutDiscarded(basePlan, answer.discardKeys)
        : { plan: basePlan, removed: [] },
    [basePlan, answer],
  );
  const [phase, setPhase] = useState<Phase>({ name: "preview" });
  const [items, setItems] = useState(initialItems);
  const [undoError, setUndoError] = useState<string | null>(null);
  const [undoing, setUndoing] = useState(false);
  const [undone, setUndone] = useState(false);
  // Lo ya subido y los ids ya elegidos: un reintento sigue donde quedó, sin duplicar
  const assetIds = useRef(new Map<string, string>());
  const prepared = useRef<PreparedMove | null>(null);
  const sent = useRef(0);

  async function copy(text: string, what: "map" | "ficha") {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(what);
    } catch {
      setCopied("failed");
    }
    setTimeout(() => setCopied(null), 2500);
  }

  function applyAnswer() {
    if (!basePlan) return;
    const result = parseMapAnswer(mapText, basePlan);
    if (!result.ok) {
      setMapError(result.error);
      return;
    }
    setMapError(null);
    prepared.current = null;
    setAnswer(result.answer);
  }

  const fichaPage = answer?.fichaKey ? plan?.pages.find((p) => p.key === answer.fichaKey) : null;
  const inventoryTable = answer?.inventory
    ? plan?.tables.find((x) => x.path === answer.inventory!.tablePath)
    : null;

  const reviewLines = plan ? describeReview(plan.review, reviewTexts) : [];
  const photoBytes = plan?.assets.reduce((sum, a) => sum + a.bytes, 0) ?? 0;
  const blocked =
    !plan ||
    plan.assets.length > PHOTO_LIMIT ||
    plan.pages.length > MAX_PAGES ||
    plan.pages.length === 0;

  /** Sube las fotos del plan (o solo las de `onlyPaths`) ya achicadas; las que no suben quedan avisadas. */
  async function uploadPhotos(onlyPaths?: Set<string>) {
    if (!plan || !entries) return null;
    // Obsidian: los bytes salen de la lectura de la bóveda (con los adjuntos); Notion: de los archivos
    const byPath = new Map<string, { data: Uint8Array }>(
      built && "bytes" in built
        ? [...built.bytes].map(([path, data]) => [path, { data }])
        : entries.map((e) => [e.path, e]),
    );
    const assets = plan.assets.filter((a) => !onlyPaths || onlyPaths.has(a.path));
    let at = 0;
    for (const asset of assets) {
      at++;
      if (assetIds.current.has(asset.path)) continue;
      setPhase({ name: "running", text: t.working.photos(at, assets.length) });
      const entry = byPath.get(asset.path);
      if (!entry) continue;
      try {
        const ext = asset.path.split(".").pop()?.toLowerCase() ?? "";
        const file = new File([entry.data as BlobPart], "foto", { type: MIME_BY_EXT[ext] });
        const [main, thumb] = await Promise.all([
          compressImage(file, MAIN_SIDE),
          compressImage(file, THUMB_SIDE, 0.8),
        ]);
        const form = new FormData();
        form.set("worldId", worldId);
        form.set("width", String(main.width));
        form.set("height", String(main.height));
        form.set("image", new File([main.blob], "foto.webp", { type: "image/webp" }));
        form.set("thumb", new File([thumb.blob], "miniatura.webp", { type: "image/webp" }));
        const result = await uploadNotionPhoto(form);
        if (result.ok) assetIds.current.set(asset.path, result.assetId);
        // Una foto que no sube no frena todo: queda avisada y su lugar pasa a texto
      } catch {
        // la imagen no se pudo leer: igual
      }
    }
    return assetIds.current;
  }

  /** Elegir la carpeta de adjuntos de Obsidian: solo se leen sus imágenes. */
  async function pickAttachments(files: File[]) {
    setAttachmentsError(false);
    const isImage = (name: string) => /\.(png|jpe?g|gif|webp|avif|bmp)$/i.test(name);
    // También sirve la carpeta de adjuntos comprimida en un .zip
    const only = files.length === 1 ? files[0]! : null;
    if (only && /\.zip$/i.test(only.name)) {
      try {
        const entries = (await readZip(new Uint8Array(await only.arrayBuffer()))).filter((e) =>
          isImage(e.path),
        );
        if (entries.length === 0) setAttachmentsError(true);
        else setAttachments(entries);
      } catch {
        setAttachmentsError(true);
      }
      return;
    }
    const images = files.filter((f) => isImage(f.name));
    if (images.length === 0) {
      setAttachmentsError(true);
      return;
    }
    try {
      setAttachments(await readFolder(images));
    } catch {
      setAttachmentsError(true);
    }
  }

  /** Obsidian: suma solo las imágenes que vienen de afuera a la mudanza ya hecha, sin repetir nada. */
  async function addImagesOnly(moveId: string) {
    if (!built || !("imagePatches" in built)) return;
    const patches = built.imagePatches;
    try {
      const paths = new Set(patches.flatMap((p) => p.blocks.map((b) => b.assetPath!)));
      const ids = await uploadPhotos(paths);
      if (!ids) return;
      setPhase({ name: "running", text: notionT.obsidian.addingImages(0, patches.length) });
      const found = await findMovePagesForImages({
        worldSlug,
        sheetId,
        moveId,
        titles: [...new Set(patches.map((p) => p.title))],
      });
      if (!found.ok) {
        setPhase({ name: "stopped", error: found.error });
        return;
      }
      // Mismo título: gana la que tiene más de las carpetas de arriba en común (la mudanza vieja pudo
      // traer más carpetas); si empatan, la que se creó primero. Cada página se usa una sola vez.
      const taken = new Set<string>();
      let added = 0;
      let pagesDone = 0;
      let skipped = 0;
      let notFound = 0;
      for (const [at, patch] of patches.entries()) {
        setPhase({ name: "running", text: notionT.obsidian.addingImages(at + 1, patches.length) });
        let existing: (typeof found.pages)[number] | undefined;
        let best = -1;
        for (const page of found.pages) {
          if (page.title !== patch.title || taken.has(page.id)) continue;
          const score = patch.path.filter((title) => page.path.includes(title)).length;
          if (score > best) {
            best = score;
            existing = page;
          }
        }
        if (existing) taken.add(existing.id);
        if (!existing) {
          notFound++;
          continue;
        }
        // Si ya tiene todas sus imágenes (se corrió antes), no se repite
        if (existing.images >= patch.total) {
          skipped++;
          continue;
        }
        let last = existing.last;
        const ops: Record<string, unknown>[] = [];
        for (const block of patch.blocks) {
          const asset = ids.get(block.assetPath!);
          if (!asset) continue;
          last = generateKeyBetween(last, null);
          ops.push({
            op: "insert",
            id: crypto.randomUUID(),
            parent_id: null,
            type: "image",
            content: { ...block.content, asset_id: asset },
            position: last,
          });
        }
        if (ops.length === 0) continue;
        const result = await applyBlockOps(existing.id, ops);
        if (result.error) {
          setPhase({ name: "stopped", error: result.error });
          return;
        }
        added += ops.length;
        pagesDone++;
      }
      // El aviso de la carpeta «Original de Obsidian»: se saca si ya no falta nada, o se actualiza el número
      if (found.notice && "missingImages" in built) {
        const left = built.missingImages.length;
        await applyBlockOps(
          found.notice.pageId,
          left === 0
            ? [{ op: "delete", id: found.notice.blockId }]
            : [
                {
                  op: "update",
                  id: found.notice.blockId,
                  type: "paragraph",
                  content: noticeContent(
                    left,
                    `/w/${worldSlug}/fichas/${sheetId}/importar?imagenes=1`,
                  ),
                },
              ],
        );
      }
      setPhase({ name: "images", added, pages: pagesDone, skipped, notFound });
    } catch {
      setPhase({ name: "stopped", error: t.errors.generic });
    }
  }

  async function start() {
    if (!plan || blocked) return;
    setUndone(false);
    try {
      const ids = await uploadPhotos();
      if (!ids) return;
      prepared.current ??= prepareMove(
        plan,
        ids,
        obsidian ? `${t.title} · ${new Date().toLocaleDateString("es")}` : notionT.originalFolder,
        undefined,
        // Lo traído cuelga de la ficha del personaje, no del diario
        "personaje",
      );
      await sendFrom(sent.current);
    } catch {
      setPhase({ name: "stopped", error: t.errors.generic });
    }
  }

  async function sendFrom(from: number) {
    const move = prepared.current;
    if (!move) return;
    for (let i = from; i < move.batches.length; i++) {
      const { importId, ...batch } = move.batches[i]!;
      setPhase({ name: "running", text: t.working.pages(i + 1, move.batches.length) });
      const outcome = await importNotionBatch({
        worldSlug,
        sheetId,
        moveId: move.moveId,
        importId,
        batch,
      });
      if (!outcome.ok) {
        sent.current = i;
        setPhase({ name: "stopped", error: outcome.error });
        setItems(await listNotionImports({ worldSlug, sheetId }));
        return;
      }
      sent.current = i + 1;
    }
    setItems(await listNotionImports({ worldSlug, sheetId }));
    const itemsDone = await sendObjects();
    if (!itemsDone) return;
    await sendBoards(move);
    setPhase({
      name: "done",
      pages: plan?.pages.length ?? 0,
      moveId: move.moveId,
      items: createdItems.current.length,
      abilities: createdAbilities.current.length,
      itemsFailed: itemsFailed.current,
      boards: createdBoards.current.length,
      boardsFailed: boardsFailed.current,
    });
  }

  /** Los lienzos de Obsidian pasan a tableros (solo el GM puede crearlos: a otra persona se le avisa). */
  async function sendBoards(move: PreparedMove) {
    const boards = built?.boards ?? [];
    for (let i = boardsSent.current; i < boards.length; i++) {
      const board = boards[i]!;
      setPhase({ name: "running", text: notionT.obsidian.workingBoards(i + 1, boards.length) });
      boardsSent.current = i + 1;
      const created = await createBoard(worldSlug, { kind: "canvas", name: board.name });
      if (!created.ok || !created.id) {
        boardsFailed.current++;
        continue;
      }
      const boardId = created.id;
      createdBoards.current.push(boardId);
      const nodeIds = new Map<string, string>();
      for (const node of board.nodes) {
        const pageId = node.pageKey ? move.pageIds.get(node.pageKey) : undefined;
        const id = crypto.randomUUID();
        const placed = await place(
          worldSlug,
          { type: "board", boardId, x: node.x, y: node.y, id },
          pageId ? { type: "page", id: pageId } : { type: "note", text: node.note ?? "" },
        );
        if (placed.ok && placed.id) nodeIds.set(node.id, placed.id);
      }
      for (const edge of board.edges) {
        const from = nodeIds.get(edge.from);
        const to = nodeIds.get(edge.to);
        if (from && to)
          await connect(worldSlug, boardId, {
            from,
            to,
            label: edge.label,
            directed: edge.directed,
          });
      }
    }
  }

  /** Los objetos de Obsidian van al inventario de la ficha, cada uno con la página de su texto. */
  async function sendObjects(): Promise<boolean> {
    for (let i = itemsSent.current; i < objects.length; i++) {
      const item = objects[i]!;
      setPhase({ name: "running", text: o.workingItems(i + 1, objects.length) });
      const created = await createSheetItem({ worldSlug, sheetId, name: item.name });
      if (!created.ok) {
        // Si ni siquiera se puede crear el primero, no hay nada que seguir intentando
        if (createdItems.current.length === 0 && i === 0) {
          setPhase({ name: "stopped", error: created.error });
          return false;
        }
        itemsFailed.current++;
        itemsSent.current = i + 1;
        continue;
      }
      createdItems.current.push(created.id);
      itemsSent.current = i + 1;
      const patch = await updateSheetItem({
        worldSlug,
        itemId: created.id,
        patch: {
          quantity: item.quantity,
          types: item.types,
          description: item.description,
          rarity: item.rarity,
          ...(item.uses !== null ? { uses: item.uses } : {}),
        },
      });
      if (!patch.ok) itemsFailed.current++;
      if (item.equipped)
        await setSheetItemEquipped({ worldSlug, itemId: created.id, equipped: true });
      if (item.ops.length > 0) {
        const page = await ensureItemPage({ worldSlug, itemId: created.id });
        if (page.ok) {
          for (let at = 0; at < item.ops.length; at += OPS_PER_CALL) {
            const saved = await applyBlockOps(page.id, item.ops.slice(at, at + OPS_PER_CALL));
            if (saved.error) {
              itemsFailed.current++;
              break;
            }
          }
        } else itemsFailed.current++;
      }
    }
    return sendAbilities();
  }

  /** Las habilidades van al apartado de habilidades de la ficha: nombre, categoría y texto. */
  async function sendAbilities(): Promise<boolean> {
    if (abilitiesSent.current === 0) {
      for (const category of new Set(abilities.flatMap((a) => (a.category ? [a.category] : [])))) {
        await addAbilityCategory({ worldSlug, sheetId, category });
      }
    }
    for (let i = abilitiesSent.current; i < abilities.length; i++) {
      const ability = abilities[i]!;
      setPhase({ name: "running", text: o.workingAbilities(i + 1, abilities.length) });
      abilitiesSent.current = i + 1;
      const created = await createAbility({ worldSlug, sheetId, name: ability.name });
      if (!created.ok || !created.id) {
        itemsFailed.current++;
        continue;
      }
      createdAbilities.current.push(created.id);
      const patch = await updateAbility({
        worldSlug,
        id: created.id,
        patch: { category: ability.category, description: ability.description },
      });
      if (!patch.ok) itemsFailed.current++;
      // Activa o Pasiva, leído del texto; si no alcanza, queda sin decidir
      const nature = guessNature(ability.description);
      if (nature) await setAbilityNature({ worldSlug, id: created.id, nature });
    }
    await sendReminders();
    return true;
  }

  /** Los renglones de «Notas» se suman a los recordatorios que ya había, sin repetir ninguno. */
  async function sendReminders() {
    if (!built || built.reminders.length === 0) return;
    const current = await loadReminders({ worldSlug, sheetId });
    if (!current.ok) return setRemindersFailed(true);
    const all = [...new Set([...current.reminders, ...built.reminders])];
    if (all.length === current.reminders.length) return;
    const saved = await saveReminders({ worldSlug, sheetId, reminders: all.slice(0, 30) });
    setRemindersFailed(!saved.ok || all.length > 30);
  }

  async function removeObjects() {
    for (const id of createdAbilities.current) await deleteAbility({ worldSlug, id });
    createdAbilities.current = [];
    for (const itemId of createdItems.current) await deleteSheetItem({ worldSlug, itemId });
    createdItems.current = [];
    for (const boardId of createdBoards.current) await deleteBoard(worldSlug, boardId);
    createdBoards.current = [];
    setRemovedItems(true);
  }

  /** El archivo de la ficha, con el id de esta ficha, para la pantalla de importar la ficha. */
  function openSheet() {
    if (built?.ficha && onSheet) onSheet(built.ficha);
  }

  async function undoMove(moveId: string) {
    setUndoing(true);
    setUndoError(null);
    setUndone(false);
    try {
      let current = items;
      const live = () =>
        current.filter((i) => i.moveId === moveId && !i.undone).sort((a, b) => b.seq - a.seq);
      while (live().length > 0) {
        const outcome = await undoNotionImport({ worldSlug, sheetId, importId: live()[0]!.id });
        if (!outcome.ok) {
          setUndoError(outcome.error);
          current = await listNotionImports({ worldSlug, sheetId });
          setItems(current);
          return;
        }
        current = outcome.items;
        setItems(current);
      }
      setUndone(true);
    } catch {
      setUndoError(t.errors.generic);
    } finally {
      setUndoing(false);
    }
  }

  const history = moves(items);
  const imagesPanel =
    built && "missingImages" in built ? (
      <>
        {built.folders.length > 1 && (
          <div className="flex flex-col gap-1">
            <label htmlFor="obsidian-only" className="text-sm font-semibold">
              {notionT.obsidian.pickFolderTitle}
            </label>
            <p className="text-wiki-muted text-sm">{notionT.obsidian.pickFolderHint}</p>
            <select
              id="obsidian-only"
              value={only}
              onChange={(event) => setOnly(event.target.value)}
              className="border-wiki-border bg-wiki-bg rounded-wiki min-h-11 self-start border px-2 text-sm"
            >
              <option value="">{notionT.obsidian.pickFolderAll}</option>
              {built.folders.map((folder) => (
                <option key={folder} value={folder}>
                  {folder}
                </option>
              ))}
            </select>
          </div>
        )}
        {(built.missingImages.length > 0 || attachments.length > 0) && (
          <div className="flex flex-col gap-1">
            <p role="status" className="text-sm">
              {built.missingImages.length > 0
                ? attachments.length > 0
                  ? notionT.obsidian.stillMissing(built.missingImages.length)
                  : notionT.obsidian.missingImages(built.missingImages.length)
                : notionT.obsidian.attachmentsFound(attachments.length)}
            </p>
            {built.missingImages.length > 0 && (
              <details className="text-wiki-muted text-sm">
                <summary className="cursor-pointer">{built.missingImages.length}</summary>
                <ul className="list-disc pl-5">
                  {built.missingImages.map((name) => (
                    <li key={name}>{name}</li>
                  ))}
                </ul>
              </details>
            )}
            <label className={`${button} cursor-pointer self-start`}>
              {notionT.obsidian.pickAttachments}
              <input
                type="file"
                className="sr-only"
                aria-label={notionT.obsidian.pickAttachments}
                // @ts-expect-error: elegir una carpeta entera (no está en los tipos de React)
                webkitdirectory=""
                multiple
                onChange={(event) => {
                  const files = Array.from(event.target.files ?? []);
                  event.target.value = "";
                  if (files.length) void pickAttachments(files);
                }}
              />
            </label>
            {attachmentsError && (
              <p role="alert" className="text-wiki-danger text-sm">
                {notionT.obsidian.noImagesThere}
              </p>
            )}
          </div>
        )}
        {built.imagePatches.length > 0 && history.some((m) => m.live.length > 0) && (
          <div className="flex flex-col gap-1">
            <button
              type="button"
              className={`${button} self-start`}
              onClick={() => void addImagesOnly(history.find((m) => m.live.length > 0)!.moveId)}
            >
              {notionT.obsidian.addImagesOnly}
            </button>
            <p className="text-wiki-muted text-sm">{notionT.obsidian.addImagesHint}</p>
          </div>
        )}
      </>
    ) : null;
  return (
    <div className="flex flex-col gap-4">
      {plan && phase.name === "preview" && imagesOnly && (
        <section aria-label={notionT.obsidian.imagesModeTitle} className="flex flex-col gap-3">
          {imagesPanel}
          {built && "imagePatches" in built && built.imagePatches.length === 0 && (
            <p className="text-wiki-muted text-sm">{notionT.obsidian.imagesNothingYet}</p>
          )}
          <button type="button" className={`${button} self-start`} onClick={onClose}>
            {t.cancel}
          </button>
        </section>
      )}
      {plan && phase.name === "preview" && !imagesOnly && (
        <section aria-label={t.previewTitle} className="flex flex-col gap-3">
          <p className="text-sm">{t.recognized}</p>
          <h2 className="font-display text-lg">{t.previewTitle}</h2>
          <p className="text-sm font-semibold">
            {t.summary(plan.pages.length, plan.assets.length)}
          </p>
          {plan.assets.length > 0 && (
            <p className="text-wiki-muted text-sm">{t.photoSize(formatBytes(photoBytes))}</p>
          )}
          {objects.length > 0 && <p className="text-sm">{o.objects(objects.length)}</p>}
          {abilities.length > 0 && <p className="text-sm">{o.abilities(abilities.length)}</p>}
          {objects.length === 0 && templateRows > 0 && (
            <p className="text-sm">{notionT.notion.noItems}</p>
          )}
          {
            <p className="text-sm">
              {built?.fichaSummary
                ? o.sheet(
                    built.fichaSummary.values,
                    built.fichaSummary.created,
                    built.fichaSummary.notes,
                  )
                : o.noSheet}
            </p>
          }
          {built && built.reminders.length > 0 && (
            <p className="text-sm">{notionT.reminders(built.reminders.length)}</p>
          )}
          {imagesPanel}
          {plan.assets.length > PHOTO_LIMIT && (
            <p role="alert" className="text-wiki-danger text-sm">
              {t.tooManyPhotos(plan.assets.length, PHOTO_LIMIT)}
            </p>
          )}
          {plan.pages.length > MAX_PAGES && (
            <p role="alert" className="text-wiki-danger text-sm">
              {t.tooManyPages(MAX_PAGES)}
            </p>
          )}
          <div>
            <h3 className="text-sm font-semibold">{t.whereTitle}</h3>
            <p className="text-wiki-muted text-sm">{t.where}</p>
          </div>
          <div>
            <h3 className="text-sm font-semibold">{t.reviewTitle}</h3>
            {reviewLines.length === 0 ? (
              <p className="text-wiki-muted text-sm">{t.reviewNone}</p>
            ) : (
              <>
                <p className="text-wiki-muted text-sm">{t.reviewHint}</p>
                <ul className="mt-1 flex flex-col gap-1 text-sm">
                  {reviewLines.map((line) => (
                    <li key={line.kind}>
                      {line.text}
                      {line.details.length > 0 && (
                        <details className="text-wiki-muted">
                          <summary className="cursor-pointer">{line.details.length}</summary>
                          <ul className="list-disc pl-5">
                            {line.details.map((d) => (
                              <li key={d}>{d}</li>
                            ))}
                          </ul>
                        </details>
                      )}
                    </li>
                  ))}
                </ul>
              </>
            )}
          </div>
          {!obsidian && (
            <section
              aria-label={t.map.title}
              className="border-wiki-border rounded-wiki flex flex-col gap-2 border p-3"
            >
              <h3 className="text-sm font-semibold">{t.map.title}</h3>
              <p className="text-wiki-muted text-sm">{t.map.intro}</p>
              {answer ? (
                <div className="flex flex-col gap-1 text-sm">
                  <p>{fichaPage ? t.map.ficha(fichaPage.title) : t.map.noFicha}</p>
                  <p>{t.map.discarded(removed.length)}</p>
                  {removed.length > 0 && (
                    <ul className="text-wiki-muted list-disc pl-5">
                      {removed.slice(0, 20).map((page) => (
                        <li key={page.key}>{page.title}</li>
                      ))}
                    </ul>
                  )}
                  {inventoryTable && <p>{t.map.inventory(inventoryTable.title)}</p>}
                  <button
                    type="button"
                    className={`${button} self-start`}
                    onClick={() => {
                      setAnswer(null);
                      prepared.current = null;
                    }}
                  >
                    {t.map.clear}
                  </button>
                </div>
              ) : (
                <>
                  <button
                    type="button"
                    className={`${button} self-start`}
                    onClick={() => basePlan && copy(buildMapFile(basePlan), "map")}
                  >
                    {copied === "map"
                      ? t.map.copied
                      : copied === "failed"
                        ? t.map.copyFailed
                        : t.map.copy}
                  </button>
                  <label htmlFor="notion-map" className="text-sm font-semibold">
                    {t.map.pasteLabel}
                  </label>
                  <textarea
                    id="notion-map"
                    value={mapText}
                    onChange={(event) => setMapText(event.target.value)}
                    rows={4}
                    spellCheck={false}
                    className="border-wiki-border bg-wiki-bg rounded-wiki w-full border p-2 font-mono text-xs"
                  />
                  {mapError && (
                    <p role="alert" className="text-wiki-danger text-sm">
                      {mapError}
                    </p>
                  )}
                  <button type="button" className={`${button} self-start`} onClick={applyAnswer}>
                    {t.map.use}
                  </button>
                </>
              )}
            </section>
          )}
          <div className="flex flex-wrap gap-2">
            <button type="button" className={primary} disabled={blocked} onClick={start}>
              {t.start}
            </button>
            <button type="button" className={button} onClick={onClose}>
              {t.cancel}
            </button>
          </div>
        </section>
      )}

      {phase.name === "running" && (
        <p role="status" className="text-sm">
          {phase.text} <span className="text-wiki-muted">{t.working.keep}</span>
        </p>
      )}
      {phase.name === "stopped" && (
        <div className="flex flex-col gap-2">
          <p role="alert" className="text-wiki-danger text-sm">
            {phase.error}
          </p>
          <div className="flex flex-wrap gap-2">
            <button type="button" className={primary} onClick={start}>
              {t.retry}
            </button>
            <button type="button" className={button} onClick={onClose}>
              {t.cancel}
            </button>
          </div>
        </div>
      )}
      {phase.name === "images" && (
        <div className="flex flex-col gap-2">
          <p role="status" className="text-sm font-semibold">
            {notionT.obsidian.imagesDone(phase.added, phase.pages)}
          </p>
          {phase.skipped > 0 && (
            <p className="text-wiki-muted text-sm">
              {notionT.obsidian.imagesSkipped(phase.skipped)}
            </p>
          )}
          {phase.notFound > 0 && (
            <p role="alert" className="text-wiki-danger text-sm">
              {notionT.obsidian.imagesNotFound(phase.notFound)}
            </p>
          )}
          <button type="button" className={`${button} self-start`} onClick={onClose}>
            {t.another}
          </button>
        </div>
      )}
      {phase.name === "done" && (
        <div className="flex flex-col gap-2">
          <p role="status" className="text-sm font-semibold">
            {t.done(phase.pages)}
          </p>
          {phase.items > 0 && (
            <p role="status" className="text-sm">
              {removedItems ? o.removedItems : o.doneItems(phase.items)}
            </p>
          )}
          {phase.abilities > 0 && !removedItems && (
            <p role="status" className="text-sm">
              {o.doneAbilities(phase.abilities)}
            </p>
          )}
          {phase.itemsFailed > 0 && (
            <p role="alert" className="text-wiki-danger text-sm">
              {o.itemsFailed(phase.itemsFailed)}
            </p>
          )}
          {remindersFailed && (
            <p role="alert" className="text-wiki-danger text-sm">
              {notionT.remindersFailed}
            </p>
          )}
          {phase.boards > 0 && !removedItems && (
            <p role="status" className="text-sm">
              {o.doneBoards(phase.boards)}
            </p>
          )}
          {phase.boardsFailed > 0 && (
            <p role="alert" className="text-wiki-danger text-sm">
              {o.boardsFailed(phase.boardsFailed)}
            </p>
          )}
          {(phase.items > 0 || phase.abilities > 0 || phase.boards > 0) && !removedItems && (
            <button type="button" className={`${button} self-start`} onClick={removeObjects}>
              {o.removeItems}
            </button>
          )}
          {built?.ficha && onSheet && (
            <div className="flex flex-col gap-1">
              <button type="button" className={`${primary} self-start`} onClick={openSheet}>
                {o.openSheet}
              </button>
              <p className="text-wiki-muted text-sm">{o.sheetHint}</p>
            </div>
          )}
          {!obsidian && fichaPage && plan && (
            <div className="flex flex-col gap-1">
              <button
                type="button"
                className={`${button} self-start`}
                onClick={() => {
                  const result = fichaText(plan, fichaPage.key);
                  if (result) void copy(result.text, "ficha");
                }}
              >
                {copied === "ficha" ? t.map.copied : t.map.copyFicha}
              </button>
              <p className="text-wiki-muted text-sm">{t.map.fichaHint}</p>
              {fichaText(plan, fichaPage.key)?.cut && (
                <p className="text-wiki-muted text-sm">{t.map.fichaCut}</p>
              )}
            </div>
          )}
          <div className="flex flex-wrap gap-2">
            <Link className={primary} href={pageHref(worldSlug, phase.moveId)}>
              {t.openFolder}
            </Link>
            <button type="button" className={button} onClick={onClose}>
              {t.another}
            </button>
          </div>
        </div>
      )}

      {history.length > 0 && (
        <section aria-label={t.historyTitle} className="flex flex-col gap-2">
          <h2 className="text-sm font-semibold">{t.historyTitle}</h2>
          <p className="text-wiki-muted text-sm">{t.undoExplain}</p>
          <ul className="flex flex-col gap-2">
            {history.map((move) => (
              <li
                key={move.moveId}
                className="border-wiki-border rounded-wiki flex flex-wrap items-center gap-2 border p-2 text-sm"
              >
                <span className="flex-1">
                  {t.historyRow(new Date(move.createdAt).toLocaleDateString("es"), move.pages)}
                  {move.live.length === 0 && ` · ${t.undoneTag}`}
                </span>
                {move.live.length > 0 && (
                  <>
                    <Link className={button} href={pageHref(worldSlug, move.moveId)}>
                      {t.openFolder}
                    </Link>
                    <button
                      type="button"
                      className={button}
                      disabled={undoing}
                      onClick={() => undoMove(move.moveId)}
                    >
                      {undoing ? t.undoing : t.undoAll}
                    </button>
                  </>
                )}
              </li>
            ))}
          </ul>
          {undoError && (
            <p role="alert" className="text-wiki-danger text-sm">
              {undoError}
            </p>
          )}
          {undone && (
            <p role="status" className="text-sm">
              {t.undoneAll}
            </p>
          )}
        </section>
      )}
    </div>
  );
}
