"use client";

import { CalloutIcon } from "@/components/editor/callout-icon";
import type { Editor, JSONContent } from "@tiptap/core";
import { generateKeyBetween } from "fractional-indexing";
import { ArrowUUpLeftIcon } from "@/components/icons/arrow-u-up-left";
import { ArrowUUpRightIcon } from "@/components/icons/arrow-u-up-right";
import { CaretDownIcon } from "@/components/icons/caret-down";
import { CaretRightIcon } from "@/components/icons/caret-right";
import { CheckIcon } from "@/components/icons/check";
import { CircleNotchIcon } from "@/components/icons/circle-notch";
import { CloudSlashIcon } from "@/components/icons/cloud-slash";
import { LockSimpleIcon } from "@/components/icons/lock-simple";
import {
  type ReactNode,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { usePathname } from "@/components/panels/panel-context";
import { es } from "@/i18n/es";
import { esDungeons } from "@/i18n/dungeons";
import { type CatalogItem, filterCatalog } from "@/lib/blocks/catalog";
import { changedBlockIds, diffOps, HISTORY_LIMIT } from "@/lib/blocks/history";
import { queueOp } from "@/lib/blocks/op-queue";
import { docOf, plainText } from "@/lib/blocks/plain-text";
import { newTable, tableOf, tableToContent } from "@/lib/blocks/table";
import type { BlockOp, BlockType } from "@/lib/blocks/schema";
import {
  blockRowSpacing,
  calloutVariantClass,
  calloutVariants,
  isTextBlock,
  listNumbers,
  panelVariantClass,
  panelVariants,
  textBlockClass,
  typeAfterEnter,
} from "@/lib/blocks/text-blocks";
import {
  childrenMap,
  descendantsDeepestFirst,
  type FlatBlock,
  flattenTree,
  type NestedBlock,
  isInside,
  readingOrder,
  siblingsOf,
} from "@/lib/blocks/tree";
import {
  isSheetBlock,
  newSheetContent,
  pageVariables,
  type SheetPropertyInput,
  sheetBlockKeys,
} from "@/lib/sheet/sheet";
import { applyPublishedImages, retargetSnapshot } from "@/lib/image-edit/applied";
import { type AppliedImage, useAppliedImages } from "@/lib/image-edit/pending";
import { editorHref } from "@/lib/image-edit/targets";
import { type AudienceGroups, inheritedVisibility, type VisibilityValue } from "@/lib/visibility";
import { applyBlockOps } from "@/server/actions/blocks";
import { getEditedImageInfo, revertImageEdit } from "@/server/actions/image-edit";
import { createSavePoint } from "@/server/actions/save-points";
import { fetchSheetValues } from "@/server/actions/sheets";
import type { ImageInfo } from "@/server/queries/assets";
import type { BlockNode } from "@/server/queries/blocks";
import { CodeBlock } from "./code-block";
import { SETTLE_AUTOSAVE_EVENT } from "./editor-events";
import { TableBlock } from "./table-block";
import { useBlockDrag } from "./use-block-drag";
import { BlockMenu } from "./block-menu";
import { AudioBlock } from "./audio-block";
import { ImageBlock } from "./image-block";
import { CollectionEmbed } from "../collections/collection-embed";
import { DungeonEmbed } from "../dungeons/dungeon-embed";
import { MapEmbed } from "../maps/map-embed";
import { useSheetEvents } from "../sheet/live-sheet";
import { SheetBlockEditor } from "../sheet/sheet-block-editor";
import { LinkHelper } from "./link-helper";
import { SaveButton } from "./save-button";
import type { BlockKeyHandlers } from "./block-keys";
import { SlashMenu } from "./slash-menu";
import { TextBlock } from "./text-block";
import { VisibilityBadge } from "../visibility/visibility-picker";

type EditorBlock = FlatBlock;
type SaveStatus = "saved" | "pending" | "saving" | "error";
type FocusTarget = { id: string; where: "start" | "end" | number };
type Slash = { blockId: string; query: string; selected: number };

const SAVE_DELAY_MS = 1000; // autoguardado ~1 s después de dejar de escribir (ED-13)
const TYPING_BURST_MS = 1000; // escribir seguido en un bloque = un solo paso de deshacer
const SAME_GESTURE_MS = 50; // cambios encadenados de una misma acción (Enter, "/"…) = un paso

/** Pone el cursor en un campo de un bloque que aún se está dibujando (espera unos cuadros). */
function focusInside(blockId: string, selector: string) {
  let tries = 0;
  const attempt = () => {
    const field = document.querySelector<HTMLElement>(`#b-${blockId} ${selector}`);
    if (field) field.focus();
    else if ((tries += 1) < 20) requestAnimationFrame(attempt);
  };
  requestAnimationFrame(attempt);
}

/** Bloques del servidor → árbol del editor (la visibilidad solo llega al GM, que es quien edita). */
const toNested = (nodes: BlockNode[]): NestedBlock[] =>
  nodes.map((node) => ({
    id: node.id,
    type: node.type,
    content: node.content,
    position: node.position,
    visibility:
      node.visibility === "gm" || node.visibility === "custom" || node.visibility === "private"
        ? node.visibility
        : "all",
    visibleTo: node.visibleTo,
    children: toNested(node.children),
  }));

const toEditorBlocks = (nodes: BlockNode[]): EditorBlock[] => flattenTree(toNested(nodes));

// El lienzo de una página para el GM (F2.2–F2.4): bloques de texto y contenedores (columnas,
// panel, desplegable, aviso), menú "/", menú ⋮⋮, arrastrar, deshacer/rehacer y autoguardado.
// Cada cambio se convierte en una operación (ADR-003); la cola las junta y las manda en tandas.
const noProperties: SheetPropertyInput[] = [];
const noEditedSources: Record<string, string> = {};

/** Bloques que un jugador no puede usar en su diario (necesitan permisos de GM). */
const PLAYER_HIDDEN_TYPES = new Set([
  "image",
  "audio",
  "collection_view",
  "map_embed",
  "dungeon_embed",
]);

export function BlockEditor({
  worldId,
  worldSlug,
  pageId,
  initialBlocks,
  initialImages,
  audiences,
  hasUnsaved,
  collections = [],
  maps = [],
  dungeons = [],
  properties = noProperties,
  playerMode = false,
  privateBlocks = false,
  editedSources = noEditedSources,
}: {
  worldId: string;
  /** Para los enlaces de las menciones (F3.2). */
  worldSlug: string;
  pageId: string;
  /** El servidor ve cambios desde el último punto de guardado (p. ej. en la Infobox). */
  hasUnsaved: boolean;
  initialBlocks: BlockNode[];
  /** Campañas, partidas y personajes a los que se puede revelar un bloque. */
  audiences: AudienceGroups;
  /** URLs firmadas de las imágenes de la página (las calcula el servidor). */
  initialImages: Record<string, ImageInfo>;
  /** Colecciones del mundo, para el bloque "vista de colección" (ED-09). */
  collections?: { id: string; title: string }[];
  /** Mapas del mundo, para el bloque «Mapa» (solo el GM los recibe; vacío para un jugador). */
  maps?: { id: string; name: string }[];
  /** Mazmorras del mundo, para el bloque «Mazmorra» (solo el GM que edita las recibe; vacío para un jugador). */
  dungeons?: { id: string; name: string }[];
  /** Propiedades de la Infobox: las numéricas y las casillas son variables de fórmula (SHEET-03). */
  properties?: SheetPropertyInput[];
  /**
   * Un jugador escribiendo en su diario (F6.1): sin "¿Quién lo ve?" (la entrada es pública o
   * privada entera), sin puntos de guardado (son del GM) y sin bloques que necesitan permisos
   * de GM (imágenes, vistas de colección).
   */
  playerMode?: boolean;
  /** En una entrada pública de su diario, el jugador puede hacer privado un bloque (F6.2). */
  privateBlocks?: boolean;
  /**
   * F9a: `{ imagen editada → su original }` de las imágenes de la página (solo el GM las recibe). Con esto el
   * bloque ofrece «Volver a la original». Vacío: no se ofrece (las ediciones nuevas de esta sesión sí se añaden).
   */
  editedSources?: Record<string, string>;
}) {
  const catalog = (query: string) =>
    playerMode
      ? filterCatalog(query).filter((item) => !PLAYER_HIDDEN_TYPES.has(item.key))
      : filterCatalog(query);
  const [blocks, setBlocks] = useState<EditorBlock[]>(() =>
    initialBlocks.length > 0
      ? toEditorBlocks(initialBlocks)
      : [
          {
            id: crypto.randomUUID(),
            parentId: null,
            type: "paragraph",
            content: {},
            position: generateKeyBetween(null, null),
          },
        ],
  );
  const [status, setStatus] = useState<SaveStatus>("saved");
  const [saveError, setSaveError] = useState<string | null>(null);
  const [revisions, setRevisions] = useState<Record<string, number>>({});
  const [slash, setSlash] = useState<Slash | null>(null);
  const [menuFor, setMenuFor] = useState<string | null>(null);
  const [collapsed, setCollapsed] = useState<ReadonlySet<string>>(new Set());
  const [historySize, setHistorySize] = useState({ past: 0, future: 0 });
  const [images, setImages] = useState<Record<string, ImageInfo>>(initialImages);
  // F9a: de qué original sale cada imagen editada (ofrece «Volver a la original»)
  const [sources, setSources] = useState<Record<string, string>>(editedSources);
  const pathname = usePathname();
  // Ediciones desde el último punto de guardado hechas en esta pestaña (ED-13b)
  const [localDirty, setLocalDirty] = useState(false);
  const [saveShortcut, setSaveShortcut] = useState(0);

  // Copias siempre al día (varios cambios pueden llegar en el mismo instante y cada uno
  // debe partir del anterior; los manejadores de teclas leen de aquí)
  const blocksRef = useRef(blocks);
  const imagesRef = useRef(images);
  useLayoutEffect(() => {
    imagesRef.current = images;
  });
  const slashRef = useRef(slash);
  const commit = useCallback((next: EditorBlock[]) => {
    blocksRef.current = next;
    setBlocks(next);
  }, []);
  const commitSlash = useCallback((next: Slash | null) => {
    slashRef.current = next;
    setSlash(next);
  }, []);
  const find = (id: string) => blocksRef.current.find((item) => item.id === id);

  const persisted = useRef(new Set(toEditorBlocks(initialBlocks).map((block) => block.id)));
  const editors = useRef(new Map<string, Editor>());
  const pendingFocus = useRef<FocusTarget | null>(null);
  const queue = useRef<BlockOp[]>([]);
  const saving = useRef(false);
  const inflight = useRef<Promise<unknown> | null>(null);
  const editCount = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  // El guardado se reprograma a sí mismo: la ref apunta siempre a la última versión
  const flushRef = useRef<() => Promise<void>>(async () => {});

  // ── Guardado ──────────────────────────────────────────────────────
  const flush = useCallback(async () => {
    if (saving.current || queue.current.length === 0) return;
    const ops = queue.current;
    queue.current = [];
    saving.current = true;
    setStatus("saving");
    // Copia en JSON puro: los attrs de TipTap (menciones, enlaces) no son objetos "normales" y
    // React no los sabría mandar al servidor
    const request = applyBlockOps(pageId, JSON.parse(JSON.stringify(ops)) as BlockOp[]);
    inflight.current = request;
    const result = await request;
    inflight.current = null;
    saving.current = false;
    if (result.error) {
      // Lo que falló vuelve a la cola, delante de lo que se escribió mientras tanto
      queue.current = queue.current.reduce<BlockOp[]>((acc, op) => queueOp(acc, op), ops);
      setSaveError(result.error);
      setStatus("error");
      return;
    }
    setSaveError(null);
    if (queue.current.length > 0) {
      setStatus("pending");
      timer.current = setTimeout(() => void flushRef.current(), SAVE_DELAY_MS);
    } else {
      setStatus("saved");
    }
  }, [pageId]);
  useLayoutEffect(() => {
    flushRef.current = flush;
  });

  const push = useCallback(
    (op: BlockOp) => {
      queue.current = queueOp(queue.current, op);
      editCount.current += 1;
      setLocalDirty(true);
      setStatus((current) => (current === "error" ? current : "pending"));
      clearTimeout(timer.current);
      timer.current = setTimeout(() => void flush(), SAVE_DELAY_MS);
    },
    [flush],
  );

  // ── Valores de la ficha en tiempo real (F5.5, SHEET-08) ──────────
  // Cuando un jugador cambia un contador de su ficha, aquí se pone al día ese valor. Lo que
  // esta pestaña aún no ha terminado de guardar manda: no se pisa.
  const syncSheetValues = useCallback(async () => {
    const values = await fetchSheetValues(pageId);
    if (saving.current) return; // al terminar de guardar llega otro aviso
    const pending = new Set(queue.current.map((op) => op.id));
    const fresh = new Map(values.map((value) => [value.id, value.content]));
    let changed = false;
    const next = blocksRef.current.map((block) => {
      const content = fresh.get(block.id);
      if (!content || pending.has(block.id)) return block;
      if (JSON.stringify(content) === JSON.stringify(block.content)) return block;
      changed = true;
      return { ...block, content };
    });
    if (changed) commit(next);
  }, [commit, pageId]);
  useSheetEvents(pageId, syncSheetValues);

  // ── Punto de guardado (ED-13b) ────────────────────────────────────
  // Manda ya lo que quede del autoguardado y espera a que llegue. Devuelve si quedó todo enviado.
  const settle = useCallback(async () => {
    clearTimeout(timer.current);
    for (let attempt = 0; attempt < 3; attempt++) {
      if (inflight.current) await inflight.current;
      if (queue.current.length === 0) break;
      await flushRef.current();
    }
    return !inflight.current && queue.current.length === 0;
  }, []);

  // Antes de restaurar una versión, el historial pide terminar el autoguardado: si no, algo
  // escrito justo antes llegaría después y pisaría la versión restaurada
  useEffect(() => {
    const onSettle = (event: Event) => {
      (event as CustomEvent<Promise<unknown>[]>).detail.push(settle());
    };
    window.addEventListener(SETTLE_AUTOSAVE_EVENT, onSettle);
    return () => window.removeEventListener(SETTLE_AUTOSAVE_EVENT, onSettle);
  }, [settle]);

  // Primero se manda lo que quede del autoguardado; luego se crea el punto en el servidor.
  const savePoint = useCallback(
    async (label: string): Promise<string | null> => {
      if (!(await settle())) return es.savePoints.failed;
      const editsBefore = editCount.current;
      const result = await createSavePoint(pageId, label);
      if (result.error) return result.error;
      // Si se escribió algo mientras se guardaba, eso sigue sin guardar
      if (editCount.current === editsBefore) setLocalDirty(false);
      return null;
    },
    [pageId, settle],
  );

  // Ctrl+S guarda un punto (también con el cursor dentro de un bloque)
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (!(event.ctrlKey || event.metaKey) || event.key.toLowerCase() !== "s") return;
      event.preventDefault(); // que el navegador no intente "guardar la página web"
      if (!event.repeat) setSaveShortcut((count) => count + 1);
    };
    if (playerMode) return; // los puntos de guardado son del GM
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [playerMode]);

  // Avisa antes de cerrar la pestaña con cambios sin guardar
  useEffect(() => {
    const warn = (event: BeforeUnloadEvent) => {
      if (queue.current.length > 0 || saving.current) event.preventDefault();
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, []);

  // ── Historial (ED-11) ─────────────────────────────────────────────
  const past = useRef<EditorBlock[][]>([]);
  const future = useRef<EditorBlock[][]>([]);
  const lastRecord = useRef({ at: 0, kind: "", id: "" });

  /** Guarda una foto ANTES de un cambio. Escribir seguido en un bloque cuenta como un solo paso. */
  const record = useCallback((kind: "text" | "structure", id = "") => {
    const now = Date.now();
    const last = lastRecord.current;
    const sameGesture = now - last.at < SAME_GESTURE_MS;
    const sameTyping =
      kind === "text" && last.kind === "text" && last.id === id && now - last.at < TYPING_BURST_MS;
    lastRecord.current = { at: now, kind, id };
    if (sameGesture || sameTyping) return;
    past.current = [...past.current, blocksRef.current].slice(-HISTORY_LIMIT);
    future.current = [];
    setHistorySize({ past: past.current.length, future: 0 });
  }, []);

  const focus = useCallback((target: FocusTarget) => {
    const editor = editors.current.get(target.id);
    if (editor) editor.commands.focus(target.where);
    else pendingFocus.current = target; // se enfoca en cuanto su editor esté listo
  }, []);

  /** Lleva la página a una foto: manda las operaciones que faltan y refresca los editores. */
  const applySnapshot = useCallback(
    (target: EditorBlock[]) => {
      const current = blocksRef.current;
      for (const op of diffOps(current, target)) push(op);
      const changed = changedBlockIds(current, target);
      const targetIds = new Set(target.map((block) => block.id));
      for (const block of current) if (!targetIds.has(block.id)) persisted.current.delete(block.id);
      for (const id of targetIds) persisted.current.add(id);
      commit(target);
      commitSlash(null);
      setRevisions((revs) => {
        const next = { ...revs };
        for (const id of changed) next[id] = (next[id] ?? 0) + 1;
        return next;
      });
      lastRecord.current = { at: 0, kind: "", id: "" };
      const touched =
        changed[0] ?? target.find((block) => !current.some((b) => b.id === block.id))?.id;
      if (touched) focus({ id: touched, where: "end" });
    },
    [commit, commitSlash, focus, push],
  );

  const undo = useCallback(() => {
    const target = past.current.at(-1);
    if (!target) return false;
    past.current = past.current.slice(0, -1);
    future.current = [...future.current, blocksRef.current];
    setHistorySize({ past: past.current.length, future: future.current.length });
    applySnapshot(target);
    return true;
  }, [applySnapshot]);

  const redo = useCallback(() => {
    const target = future.current.at(-1);
    if (!target) return false;
    future.current = future.current.slice(0, -1);
    past.current = [...past.current, blocksRef.current];
    setHistorySize({ past: past.current.length, future: future.current.length });
    applySnapshot(target);
    return true;
  }, [applySnapshot]);

  // Ctrl+Z también cuando el cursor no está en un bloque (p. ej. después de borrar uno)
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.defaultPrevented || !(event.ctrlKey || event.metaKey)) return;
      const target = event.target as HTMLElement | null;
      if (target?.closest("input, textarea, [contenteditable=true]")) return;
      const key = event.key.toLowerCase();
      if ((key === "z" && event.shiftKey) || key === "y") {
        if (redo()) event.preventDefault();
      } else if (key === "z") {
        if (undo()) event.preventDefault();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [redo, undo]);

  // ── Imágenes que dejó el editor de imágenes (F9a) ─────────────────
  // Este estado se crea una sola vez desde `initialBlocks`, y la pantalla de la página sigue montada (y
  // oculta) mientras se edita la imagen: cuando el editor cambia el archivo de un bloque en el servidor, aquí
  // seguiría la imagen vieja. El editor deja un mensaje en memoria (`useAppliedImages`) y aquí se recoge.
  // Solo se cambia el estado LOCAL: el servidor ya tiene el cambio, así que no se encola ninguna operación,
  // no se cuenta como paso de deshacer y no se toca el estado de guardado.
  const takeApplied = useAppliedImages((state) => state.take);
  // Imágenes cuyo puntero ya se cambió pero cuyas URLs no llegaron: se piden aquí, una vez cada vez que se
  // muestra la página (mientras tanto el bloque enseña «ya no está disponible» en vez de la imagen vieja).
  const unresolvedRef = useRef(new Set<string>());
  const applyTaken = useCallback(
    (taken: Record<string, AppliedImage>) => {
      const result = applyPublishedImages(blocksRef.current, imagesRef.current, taken);
      for (const assetId of result.unresolved) unresolvedRef.current.add(assetId);
      for (const assetId of unresolvedRef.current) {
        if (result.images[assetId]) unresolvedRef.current.delete(assetId);
      }
      if (result.images !== imagesRef.current) {
        imagesRef.current = result.images as Record<string, ImageInfo>;
        setImages(imagesRef.current);
      }
      if (result.blocks !== blocksRef.current) {
        commit(result.blocks);
        // Las fotos del historial que tenían la imagen vieja pasan a la nueva: así deshacer otro cambio (un
        // pie de foto…) no devuelve el bloque a la imagen vieja en el servidor. No se añade ni se quita ningún paso.
        past.current = past.current.map((snapshot) => retargetSnapshot(snapshot, result.changes));
        future.current = future.current.map((snapshot) =>
          retargetSnapshot(snapshot, result.changes),
        );
      }
      const known = Object.values(taken).flatMap((applied) =>
        typeof applied.sourceAssetId === "string" ? [[applied.assetId, applied.sourceAssetId]] : [],
      );
      if (known.length > 0) setSources((current) => ({ ...current, ...Object.fromEntries(known) }));
    },
    [commit],
  );

  // Al montar y cada vez que Activity vuelve a mostrar la página (los efectos se destruyen al ocultarla y se
  // crean de nuevo al mostrarla), se recoge lo que haya dejado el editor para los bloques de imagen de aquí.
  const imageBlockKey = blocks
    .filter((block) => block.type === "image")
    .map((block) => block.id)
    .join(",");
  /** Pide las URLs que faltaron (una vez por llamada; si fallan se reintenta la próxima vez que se muestre). */
  const resolveUnresolved = useCallback(async () => {
    for (const assetId of [...unresolvedRef.current]) {
      try {
        const info = await getEditedImageInfo(assetId);
        if (!info) continue;
        unresolvedRef.current.delete(assetId);
        imagesRef.current = {
          ...imagesRef.current,
          [assetId]: {
            url: info.url,
            thumbUrl: info.thumbUrl,
            width: info.width,
            height: info.height,
          },
        };
        setImages(imagesRef.current);
        const sourceId = info.sourceAssetId;
        if (sourceId) setSources((current) => ({ ...current, [assetId]: sourceId }));
      } catch {
        // se reintenta cuando la página vuelva a mostrarse
      }
    }
  }, []);
  useEffect(() => {
    if (playerMode || imageBlockKey === "") return;
    const taken = takeApplied(imageBlockKey.split(","));
    if (Object.keys(taken).length > 0) applyTaken(taken);
    if (unresolvedRef.current.size > 0) void resolveUnresolved();
  }, [playerMode, imageBlockKey, takeApplied, applyTaken, resolveUnresolved]);

  /** Antes de abrir el editor de imágenes: que lo escrito esté en el servidor (si no, el editor no vería el bloque). */
  const beforeEditImage = useCallback(async () => {
    if (queue.current.length === 0 && !saving.current && !inflight.current) return true;
    return settle();
  }, [settle]);

  /** «Volver a la original» desde el bloque: lo hace el servidor y aquí se pone la imagen de vuelta. */
  const revertBlockImage = useCallback(
    async (blockId: string, assetId: string): Promise<string | null> => {
      const source = sources[assetId];
      if (!source) return es.imageEditor.errors.notFound;
      if (!(await beforeEditImage())) return es.savePoints.failed;
      const result = await revertImageEdit({
        worldId,
        target: { kind: "bloque", id: blockId, pageId },
        currentAssetId: assetId,
      });
      if (!result.ok) return result.error;
      // El servidor ya volvió a la original: primero el puntero local (si no, el siguiente autoguardado
      // mandaría la imagen editada de vuelta); las URLs se piden después.
      applyTaken({ [blockId]: { assetId: source, fromAssetId: assetId } });
      let info: Awaited<ReturnType<typeof getEditedImageInfo>> = null;
      for (let attempt = 0; attempt < 2 && !info; attempt += 1) {
        try {
          info = await getEditedImageInfo(source);
        } catch {
          // se reintenta una vez
        }
      }
      if (!info) return es.imageEditor.errors.generic;
      applyTaken({ [blockId]: { assetId: source, fromAssetId: assetId, ...info } });
      return null;
    },
    [applyTaken, beforeEditImage, pageId, sources, worldId],
  );

  // ── Ayudantes ─────────────────────────────────────────────────────
  /** El bloque vacío inicial solo se crea en la base cuando se escribe algo. */
  const ensurePersisted = useCallback(
    (block: EditorBlock) => {
      if (persisted.current.has(block.id)) return;
      persisted.current.add(block.id);
      push({
        op: "insert",
        id: block.id,
        parent_id: block.parentId,
        type: block.type as BlockType,
        content: block.content,
        position: block.position,
      });
    },
    [push],
  );

  const onReady = useCallback((id: string, editor: Editor, alive: boolean) => {
    if (!alive) {
      // Si el bloque cambió de contenedor, React crea su editor nuevo antes de que el viejo
      // termine de irse: solo se borra el registro si sigue siendo el viejo
      if (editors.current.get(id) === editor) editors.current.delete(id);
      return;
    }
    editors.current.set(id, editor);
    if (pendingFocus.current?.id === id) {
      editor.commands.focus(pendingFocus.current.where);
      pendingFocus.current = null;
    }
  }, []);

  /**
   * Cambia el tipo y/o el contenido de un bloque. Por defecto el contenido nuevo se mezcla con el
   * que había; con `replace` lo sustituye (al convertir en un contenedor).
   */
  const updateBlock = useCallback(
    (id: string, change: { type?: string; content?: Record<string, unknown> }, replace = false) => {
      const block = blocksRef.current.find((item) => item.id === id);
      if (!block) return;
      const next: EditorBlock = {
        ...block,
        type: change.type ?? block.type,
        content: change.content
          ? replace
            ? change.content
            : { ...block.content, ...change.content }
          : block.content,
      };
      commit(blocksRef.current.map((item) => (item.id === id ? next : item)));
      if (!persisted.current.has(id)) {
        ensurePersisted(next);
        return;
      }
      push({
        op: "update",
        id,
        ...(change.type ? { type: change.type as BlockType } : {}),
        ...(change.content ? { content: next.content } : {}),
      });
    },
    [commit, ensurePersisted, push],
  );

  /** Quién puede ver un bloque (PERM-04). Lo de dentro nunca es más visible (LAY-07). */
  const setBlockVisibility = useCallback(
    (id: string, value: VisibilityValue | { visibility: "private"; visibleTo: [] }) => {
      const block = blocksRef.current.find((item) => item.id === id);
      if (!block) return;
      record("structure");
      const next: EditorBlock = {
        ...block,
        visibility: value.visibility,
        visibleTo: value.visibleTo,
      };
      commit(blocksRef.current.map((item) => (item.id === id ? next : item)));
      ensurePersisted(next); // el bloque tiene que existir antes de cambiarle la visibilidad
      push({
        op: "setVisibility",
        id,
        visibility: value.visibility,
        visible_to: value.visibility === "custom" ? value.visibleTo : [],
      });
    },
    [commit, ensurePersisted, push, record],
  );

  /**
   * Crea un bloque en `parentId`, entre dos posiciones. `privateLike`: nace privado como el
   * bloque del que sale (Intro o duplicar en el diario, F6.2): lo privado nunca se hace público
   * sin querer.
   */
  const createBlock = useCallback(
    (
      parentId: string | null,
      between: [string | null, string | null],
      type: BlockType,
      content: Record<string, unknown>,
      privateLike = false,
    ) => {
      const block: EditorBlock = {
        id: crypto.randomUUID(),
        parentId,
        type,
        content,
        position: generateKeyBetween(between[0], between[1]),
        ...(privateLike ? { visibility: "private" as const } : {}),
      };
      commit([...blocksRef.current, block]);
      persisted.current.add(block.id);
      push({
        op: "insert",
        id: block.id,
        parent_id: parentId,
        type,
        content,
        position: block.position,
      });
      if (privateLike)
        push({ op: "setVisibility", id: block.id, visibility: "private", visible_to: [] });
      return block.id;
    },
    [commit, push],
  );

  /** Crea un bloque debajo de `afterId` (mismo contenedor) y pone el cursor en él. */
  const insertAfter = useCallback(
    (afterId: string, type: BlockType, content: Record<string, unknown>) => {
      const siblings = siblingsOf(blocksRef.current, afterId);
      const index = siblings.findIndex((item) => item.id === afterId);
      const after = siblings[index];
      const id = createBlock(
        after?.parentId ?? null,
        [after?.position ?? null, siblings[index + 1]?.position ?? null],
        type,
        content,
        after?.visibility === "private",
      );
      if (isTextBlock(type)) focus({ id, where: "start" });
      return id;
    },
    [createBlock, focus],
  );

  /** Crea un bloque dentro de un contenedor, al principio o al final. */
  const insertChild = useCallback(
    (
      parentId: string,
      type: BlockType,
      content: Record<string, unknown>,
      at: "start" | "end" = "end",
    ) => {
      const children = childrenMap(blocksRef.current).get(parentId) ?? [];
      const between: [string | null, string | null] =
        at === "start"
          ? [null, children[0]?.position ?? null]
          : [children.at(-1)?.position ?? null, null];
      const id = createBlock(parentId, between, type, content);
      if (isTextBlock(type)) focus({ id, where: "start" });
      return id;
    },
    [createBlock, focus],
  );

  /** Quita un bloque y todo lo que tiene dentro (se borra de lo más profundo hacia fuera). */
  const removeBlock = useCallback(
    (id: string) => {
      const doomed = [...descendantsDeepestFirst(blocksRef.current, id).map((b) => b.id), id];
      const gone = new Set(doomed);
      commit(blocksRef.current.filter((item) => !gone.has(item.id)));
      for (const doomedId of doomed) {
        if (persisted.current.has(doomedId)) push({ op: "delete", id: doomedId });
        persisted.current.delete(doomedId);
      }
    },
    [commit, push],
  );

  /** Mueve un bloque a un sitio nuevo (padre + posición). No deja meter un bloque en sí mismo. */
  const relocate = useCallback(
    (id: string, parentId: string | null, between: [string | null, string | null]) => {
      const moving = blocksRef.current.find((item) => item.id === id);
      if (!moving || moving.type === "column") return false;
      if (parentId && isInside(blocksRef.current, parentId, id)) return false;
      let position: string;
      try {
        position = generateKeyBetween(between[0], between[1]);
      } catch {
        return false; // posiciones desordenadas (no debería pasar con bloques del editor)
      }
      record("structure");
      // Al cambiar de contenedor, el bloque se vuelve a crear en pantalla: su editor actual va a
      // desaparecer, así que el foco tiene que esperar al nuevo
      if (moving.parentId !== parentId) editors.current.delete(id);
      const moved = { ...moving, parentId, position };
      commit(blocksRef.current.map((item) => (item.id === id ? moved : item)));
      if (persisted.current.has(id)) push({ op: "move", id, parent_id: parentId, position });
      else ensurePersisted(moved);
      return true;
    },
    [commit, ensurePersisted, push, record],
  );

  /** Pone un bloque encima o debajo de otro (en el contenedor de ese otro). */
  const moveBlock = useCallback(
    (id: string, targetId: string, side: "before" | "after") => {
      if (id === targetId) return false;
      const target = blocksRef.current.find((item) => item.id === targetId);
      if (!target) return false;
      const rest = siblingsOf(blocksRef.current, targetId).filter((item) => item.id !== id);
      const at = rest.findIndex((item) => item.id === targetId);
      const insertAt = side === "before" ? at : at + 1;
      return relocate(id, target.parentId, [
        rest[insertAt - 1]?.position ?? null,
        rest[insertAt]?.position ?? null,
      ]);
    },
    [relocate],
  );

  /** Mete un bloque al final de un contenedor (soltar en un hueco vacío). */
  const moveInto = useCallback(
    (id: string, containerId: string) => {
      if (id === containerId) return false;
      const children = (childrenMap(blocksRef.current).get(containerId) ?? []).filter(
        (item) => item.id !== id,
      );
      return relocate(id, containerId, [children.at(-1)?.position ?? null, null]);
    },
    [relocate],
  );

  /** Copia un bloque con todo lo que tiene dentro, debajo del original. */
  const duplicateTree = useCallback(
    (id: string) => {
      const source = blocksRef.current.find((item) => item.id === id);
      if (!source) return;
      const copyId = insertAfter(id, source.type as BlockType, source.content);
      const copyChildren = (from: string, to: string) => {
        for (const child of childrenMap(blocksRef.current).get(from) ?? []) {
          const childCopy = insertChild(to, child.type as BlockType, child.content);
          copyChildren(child.id, childCopy);
        }
      };
      copyChildren(id, copyId);
    },
    [insertAfter, insertChild],
  );

  // ── Menú "/" (ED-04) ──────────────────────────────────────────────
  const slashItems = slash ? catalog(slash.query) : [];

  const pickFromSlash = useCallback(
    (blockId: string, item: CatalogItem) => {
      record("structure");
      commitSlash(null);
      editors.current.get(blockId)?.commands.clearContent(true); // quita el "/texto"
      switch (item.type) {
        case "divider":
          updateBlock(blockId, { type: "divider", content: {} }, true);
          insertAfter(blockId, "paragraph", {});
          break;
        case "table":
          updateBlock(blockId, { type: "table", content: tableToContent(newTable()) }, true);
          insertAfter(blockId, "paragraph", {});
          pendingFocus.current = null; // el cursor va a la primera celda, no al párrafo de abajo
          focusInside(blockId, '[data-cell="0-0"]'); // se escribe en la primera celda
          break;
        case "code":
          updateBlock(blockId, { type: "code", content: { code: "", language: "" } }, true);
          insertAfter(blockId, "paragraph", {});
          pendingFocus.current = null;
          focusInside(blockId, "textarea");
          break;
        case "image":
          updateBlock(blockId, { type: "image", content: {} }, true);
          break;
        case "audio":
          updateBlock(blockId, { type: "audio", content: {} }, true);
          break;
        case "collection_view":
          updateBlock(blockId, { type: "collection_view", content: {} }, true);
          break;
        case "map_embed":
          updateBlock(blockId, { type: "map_embed", content: {} }, true);
          break;
        case "dungeon_embed":
          updateBlock(blockId, { type: "dungeon_embed", content: {} }, true);
          break;
        case "counter":
        case "progress":
        case "status_list":
        case "formula": {
          const taken = blocksRef.current.flatMap((block) =>
            sheetBlockKeys(block.type, block.content),
          );
          updateBlock(
            blockId,
            {
              type: item.type,
              content: newSheetContent(item.type, [
                ...taken,
                ...properties.map((property) => property.key),
              ]),
            },
            true,
          );
          insertAfter(blockId, "paragraph", {});
          break;
        }
        case "callout":
          updateBlock(blockId, { type: "callout", content: { variant: "info" } });
          focus({ id: blockId, where: "start" });
          break;
        case "toggle":
          updateBlock(blockId, { type: "toggle" });
          insertChild(blockId, "paragraph", {});
          focus({ id: blockId, where: "start" });
          break;
        case "panel":
          updateBlock(blockId, { type: "panel", content: { title: "", variant: "normal" } }, true);
          insertChild(blockId, "paragraph", {});
          break;
        case "columns": {
          const count = item.columns ?? 2;
          updateBlock(blockId, { type: "columns", content: {} }, true);
          let first: string | null = null;
          for (let index = 0; index < count; index += 1) {
            const column = insertChild(blockId, "column", {});
            const paragraph = insertChild(column, "paragraph", {});
            first ??= paragraph;
          }
          if (first) focus({ id: first, where: "start" });
          break;
        }
        default:
          updateBlock(blockId, { type: item.type });
          focus({ id: blockId, where: "start" });
      }
    },
    [commitSlash, focus, insertAfter, insertChild, properties, record, updateBlock],
  );

  const onTextChange = (id: string, doc: JSONContent) => {
    record("text", id);
    updateBlock(id, { content: { rich: doc } });
    const match = /^\/([\p{L}\p{N}]*)$/u.exec(plainText(doc));
    const current = slashRef.current;
    if (match) {
      const query = match[1] ?? "";
      commitSlash({
        blockId: id,
        query,
        selected: current?.query === query ? current.selected : 0,
      });
    } else if (current?.blockId === id) {
      commitSlash(null);
    }
  };

  // ── Teclas entre bloques ──────────────────────────────────────────
  /** Bloques de texto en orden de lectura (para moverse con las flechas). */
  const textInReadingOrder = () =>
    readingOrder(blocksRef.current).filter((item) => isTextBlock(item.type));

  /** El contenedor del que "sale" un bloque (de una columna se sale de todas las columnas). */
  const exitTarget = (block: EditorBlock) => {
    const parent = block.parentId ? find(block.parentId) : undefined;
    if (!parent) return undefined;
    return parent.type === "column" && parent.parentId ? find(parent.parentId) : parent;
  };

  const handlersFor = (id: string): BlockKeyHandlers => ({
    menuKey: (key) => {
      const open = slashRef.current;
      if (!open || open.blockId !== id) return false;
      const items = catalog(open.query);
      if (key === "escape") commitSlash(null);
      else if (key === "up" || key === "down") {
        const step = key === "up" ? -1 : 1;
        const count = Math.max(items.length, 1);
        commitSlash({ ...open, selected: (open.selected + step + count) % count });
      } else {
        const item = items[open.selected];
        if (!item) return false;
        pickFromSlash(id, item);
      }
      return true;
    },
    enter: (editor) => {
      const block = find(id);
      if (!block) return false;
      record("structure");
      if (!editor.state.selection.empty) editor.commands.deleteSelection();
      const empty = plainText(editor.getJSON()) === "";
      // Enter en el título de un desplegable: escribir dentro, al principio
      if (block.type === "toggle") {
        setCollapsed((current) => new Set([...current].filter((item) => item !== id)));
        insertChild(id, "paragraph", {}, "start");
        return true;
      }
      // En una lista vacía, Enter sale de la lista (como en Notion)
      if (typeAfterEnter(block.type) !== "paragraph" && empty) {
        updateBlock(id, { type: "paragraph" });
        return true;
      }
      // Párrafo vacío al final de un contenedor: Enter lo saca del contenedor
      const container = exitTarget(block);
      const siblings = siblingsOf(blocksRef.current, id);
      if (container && empty && block.type === "paragraph" && siblings.at(-1)?.id === id) {
        moveBlock(id, container.id, "after");
        focus({ id, where: "start" });
        return true;
      }
      const { doc, selection } = editor.state;
      const end = doc.content.size - 1; // final del texto del párrafo
      const after = doc.cut(selection.from, doc.content.size).toJSON() as JSONContent;
      if (selection.from < end) editor.commands.deleteRange({ from: selection.from, to: end });
      insertAfter(id, typeAfterEnter(block.type), { rich: after });
      return true;
    },
    backspaceAtStart: (editor) => {
      const block = find(id);
      if (!block) return false;
      const children = childrenMap(blocksRef.current).get(id) ?? [];
      // Un desplegable con cosas dentro no se deshace con Backspace (se perderían de vista)
      if (block.type === "toggle" && children.length > 0) return true;
      // Primero quita el formato (título, lista, cita, aviso…) y deja un párrafo
      if (block.type !== "paragraph") {
        record("structure");
        updateBlock(id, { type: "paragraph" });
        return true;
      }
      const siblings = siblingsOf(blocksRef.current, id);
      const previous = siblings[siblings.findIndex((item) => item.id === id) - 1];
      if (!previous) return true;
      // Un separador justo encima: se borra el separador
      if (previous.type === "divider") {
        record("structure");
        removeBlock(previous.id);
        return true;
      }
      const previousEditor = isTextBlock(previous.type)
        ? editors.current.get(previous.id)
        : undefined;
      if (!previousEditor) return true;
      // Une este bloque al final del de arriba
      record("structure");
      const joinAt = previousEditor.state.doc.content.size - 1;
      const inline = editor.getJSON().content?.[0]?.content ?? [];
      if (inline.length > 0) previousEditor.commands.insertContentAt(joinAt, inline);
      removeBlock(id);
      focus({ id: previous.id, where: joinAt });
      return true;
    },
    arrowUp: () => {
      const order = textInReadingOrder();
      const previous = order[order.findIndex((item) => item.id === id) - 1];
      if (!previous) return false;
      focus({ id: previous.id, where: "end" });
      return true;
    },
    arrowDown: () => {
      const order = textInReadingOrder();
      const next = order[order.findIndex((item) => item.id === id) + 1];
      if (!next) return false;
      focus({ id: next.id, where: "start" });
      return true;
    },
    shortcut: (type) => {
      record("structure");
      updateBlock(id, { type });
    },
    undo,
    redo,
    moveUp: () => {
      const siblings = siblingsOf(blocksRef.current, id);
      const previous = siblings[siblings.findIndex((item) => item.id === id) - 1];
      if (previous) moveBlock(id, previous.id, "before");
      return true;
    },
    moveDown: () => {
      const siblings = siblingsOf(blocksRef.current, id);
      const next = siblings[siblings.findIndex((item) => item.id === id) + 1];
      if (next) moveBlock(id, next.id, "after");
      return true;
    },
  });

  // ── Menú ⋮⋮ y arrastrar (ED-14, ED-02) ────────────────────────────
  const turnInto = (id: string, type: BlockType) => {
    setMenuFor(null);
    record("structure");
    updateBlock(id, { type });
    focus({ id, where: "end" });
  };
  const setVariant = (id: string, variant: string) => {
    setMenuFor(null);
    record("structure");
    updateBlock(id, { content: { variant } });
  };
  const duplicate = (id: string) => {
    setMenuFor(null);
    record("structure");
    duplicateTree(id);
  };
  const deleteFromMenu = (id: string) => {
    setMenuFor(null);
    record("structure");
    removeBlock(id);
  };

  // Arrastrar con el puntero (ratón o dedo): al soltar, mueve el bloque junto a su destino
  const {
    dragId,
    drop,
    start: grab,
  } = useBlockDrag((id, target) => {
    if (target.side === "inside") moveInto(id, target.id);
    else moveBlock(id, target.id, target.side);
  });

  /** «+»: un bloque vacío debajo con el menú «/» abierto (si este ya es un párrafo vacío, se usa este). */
  const addBelow = (id: string) => {
    const block = find(id);
    if (!block) return;
    setMenuFor(null);
    record("structure");
    const empty =
      block.type === "paragraph" &&
      plainText(docOf(block.content)) === "" &&
      !!editors.current.get(id);
    if (empty) {
      editors.current.get(id)?.chain().focus().insertContent("/").run();
      return;
    }
    const slashDoc = {
      rich: {
        type: "doc",
        content: [{ type: "paragraph", content: [{ type: "text", text: "/" }] }],
      },
    };
    const created = insertAfter(id, "paragraph", slashDoc);
    focus({ id: created, where: "end" });
    commitSlash({ blockId: created, query: "", selected: 0 });
  };

  // Clic debajo del último bloque: escribir al final
  const writeAtEnd = () => {
    const roots = childrenMap(blocksRef.current).get("") ?? [];
    const last = roots.at(-1);
    if (last && isTextBlock(last.type) && plainText(docOf(last.content)) === "") {
      focus({ id: last.id, where: "end" });
    } else if (last) {
      record("structure");
      insertAfter(last.id, "paragraph", {});
    }
  };

  // ── Dibujo ────────────────────────────────────────────────────────
  const children = childrenMap(blocks);
  // F5.2: las variables de la página se recalculan con cada cambio (el GM lo ve todo: sin 🔒)
  const variables = useMemo(() => pageVariables(blocks, properties), [blocks, properties]);
  const takenKeys = useMemo(
    () => [
      ...properties.map((property) => property.key),
      ...blocks.flatMap((block) => sheetBlockKeys(block.type, block.content)),
    ],
    [blocks, properties],
  );

  const emptySlot = (containerId: string) => (
    <button
      type="button"
      onClick={() => {
        record("structure");
        insertChild(containerId, "paragraph", {});
      }}
      data-empty-slot={containerId}
      className={`text-wiki-muted rounded-wiki w-full border border-dashed px-2 py-2 text-left text-xs ${
        drop?.id === containerId && drop.side === "inside"
          ? "border-wiki-accent"
          : "border-wiki-border"
      }`}
    >
      {es.blocks.emptyContainer}
    </button>
  );

  const textBlock = (block: EditorBlock) => (
    <TextBlock
      id={block.id}
      content={block.content}
      revision={revisions[block.id] ?? 0}
      placeholder={block.parentId ? es.blocks.placeholderShort : es.blocks.placeholder}
      handlers={handlersFor(block.id)}
      onChange={(doc) => onTextChange(block.id, doc)}
      onReady={onReady}
      worldId={worldId}
      worldSlug={worldSlug}
      pageId={pageId}
      onInsert={() => addBelow(block.id)}
    />
  );

  /**
   * Bloques con texto (párrafo, títulos, listas, aviso, desplegable…). Todos comparten la misma
   * estructura, con huecos vacíos donde no hay flecha o ícono: así, al convertir un bloque en
   * aviso o en desplegable, su editor sigue siendo el mismo (no se pierde el cursor).
   */
  const textLike = (block: EditorBlock, depth: number): ReactNode => {
    const isCallout = block.type === "callout";
    const isToggle = block.type === "toggle";
    const open = isToggle && !collapsed.has(block.id);
    const inner = children.get(block.id) ?? [];
    return (
      <div
        className={
          isCallout
            ? `bg-wiki-panel rounded-wiki border-l-4 p-3 ${
                calloutVariantClass[String(block.content.variant)] ?? calloutVariantClass.info
              }`
            : ""
        }
      >
        <div className="flex items-start gap-2">
          {isToggle ? (
            <button
              type="button"
              aria-label={open ? es.blocks.toggleClose : es.blocks.toggleOpen}
              aria-expanded={open}
              onClick={() =>
                setCollapsed((current) => {
                  const next = new Set(current);
                  if (open) next.add(block.id);
                  else next.delete(block.id);
                  return next;
                })
              }
              className="text-wiki-muted hover:text-wiki-text mt-0.5"
            >
              {open ? <CaretDownIcon size={16} /> : <CaretRightIcon size={16} />}
            </button>
          ) : null}
          {isCallout ? <CalloutIcon icon={block.content.icon} /> : null}
          <div
            className={`min-w-0 flex-1 ${isToggle ? "font-bold" : ""} ${isToggle || isCallout ? "wiki-read" : ""}`}
          >
            {textBlock(block)}
          </div>
        </div>
        {open ? (
          <div className="mt-1 flex flex-col gap-1 pl-5">
            {renderList(block.id, depth + 1)}
            {inner.length === 0 && emptySlot(block.id)}
          </div>
        ) : null}
      </div>
    );
  };

  const renderList = (parentId: string, depth: number): ReactNode => {
    const list = children.get(parentId) ?? [];
    const numbers = listNumbers(list.map((block) => block.type));
    return list.map((block, index) => renderBlock(block, numbers[index] ?? null, depth));
  };

  const body = (block: EditorBlock, depth: number): ReactNode => {
    const inner = children.get(block.id) ?? [];
    switch (block.type) {
      case "divider":
        return <hr className="border-wiki-border my-3" />;
      case "image": {
        const assetId =
          typeof block.content.asset_id === "string" ? block.content.asset_id : undefined;
        return (
          <ImageBlock
            worldId={worldId}
            caption={typeof block.content.caption === "string" ? block.content.caption : ""}
            image={assetId ? images[assetId] : undefined}
            missing={assetId !== undefined && !images[assetId]}
            onUploaded={(newAssetId, info) => {
              setImages((current) => ({ ...current, [newAssetId]: info }));
              record("structure");
              updateBlock(block.id, { content: { asset_id: newAssetId } });
            }}
            onCaption={(caption) => {
              record("text", block.id);
              updateBlock(block.id, { content: { caption } });
            }}
            canEditImage={!playerMode && assetId !== undefined && !!images[assetId]}
            editHref={
              assetId
                ? editorHref(worldSlug, assetId, { kind: "bloque", id: block.id, pageId }, pathname)
                : null
            }
            onBeforeEdit={beforeEditImage}
            onRevert={
              !playerMode && assetId && sources[assetId]
                ? () => revertBlockImage(block.id, assetId)
                : undefined
            }
          />
        );
      }
      case "table":
        return (
          <TableBlock
            table={tableOf(block.content)}
            onChange={(next, kind) => {
              if (kind === "text") record("text", block.id);
              else record("structure");
              updateBlock(block.id, { content: tableToContent(next) });
            }}
          />
        );
      case "code":
        return (
          <CodeBlock
            code={typeof block.content.code === "string" ? block.content.code : ""}
            language={typeof block.content.language === "string" ? block.content.language : ""}
            onChange={(patch) => {
              record("text", block.id);
              updateBlock(block.id, { content: patch });
            }}
          />
        );
      case "audio":
        return (
          <AudioBlock
            worldId={worldId}
            worldSlug={worldSlug}
            blockId={block.id}
            content={block.content}
            onChange={(patch, kind) => {
              if (kind === "text") record("text", block.id);
              else record("structure");
              updateBlock(block.id, { content: patch });
            }}
          />
        );
      case "map_embed": {
        const mapId = typeof block.content.map_id === "string" ? block.content.map_id : "";
        return (
          <div className="flex flex-col gap-2">
            <select
              value={mapId}
              aria-label={es.maps.embedPick}
              onChange={(event) => {
                record("structure");
                updateBlock(
                  block.id,
                  { content: event.target.value ? { map_id: event.target.value } : {} },
                  true,
                );
              }}
              className="border-wiki-border bg-wiki-bg rounded-wiki self-start border px-2 py-1 text-sm"
            >
              <option value="">{es.maps.embedPick}</option>
              {maps.map((map) => (
                <option key={map.id} value={map.id}>
                  {map.name}
                </option>
              ))}
            </select>
            {mapId && <MapEmbed worldSlug={worldSlug} mapId={mapId} />}
          </div>
        );
      }
      case "dungeon_embed": {
        const dungeonId =
          typeof block.content.dungeon_id === "string" ? block.content.dungeon_id : "";
        return (
          <div className="flex flex-col gap-2">
            <select
              value={dungeonId}
              aria-label={esDungeons.embedPick}
              onChange={(event) => {
                record("structure");
                updateBlock(
                  block.id,
                  { content: event.target.value ? { dungeon_id: event.target.value } : {} },
                  true,
                );
              }}
              className="border-wiki-border bg-wiki-bg rounded-wiki self-start border px-2 py-1 text-sm"
            >
              <option value="">{esDungeons.embedPick}</option>
              {dungeons.map((dungeon) => (
                <option key={dungeon.id} value={dungeon.id}>
                  {dungeon.name}
                </option>
              ))}
            </select>
            {dungeonId && <DungeonEmbed worldSlug={worldSlug} dungeonId={dungeonId} />}
          </div>
        );
      }
      case "collection_view": {
        const collectionId =
          typeof block.content.collection_id === "string" ? block.content.collection_id : "";
        return (
          <div className="flex flex-col gap-2">
            <select
              value={collectionId}
              aria-label={es.collections.embedPick}
              onChange={(event) => {
                record("structure");
                updateBlock(
                  block.id,
                  { content: event.target.value ? { collection_id: event.target.value } : {} },
                  true,
                );
              }}
              className="border-wiki-border bg-wiki-bg rounded-wiki self-start border px-2 py-1 text-sm"
            >
              <option value="">{es.collections.embedPick}</option>
              {collections.map((collection) => (
                <option key={collection.id} value={collection.id}>
                  {collection.title}
                </option>
              ))}
            </select>
            {collectionId && (
              <CollectionEmbed
                worldSlug={worldSlug}
                collectionId={collectionId}
                viewId={typeof block.content.view_id === "string" ? block.content.view_id : null}
                onPickView={(viewId) => {
                  record("structure");
                  updateBlock(
                    block.id,
                    {
                      content: viewId
                        ? { collection_id: collectionId, view_id: viewId }
                        : { collection_id: collectionId },
                    },
                    true,
                  );
                }}
              />
            )}
          </div>
        );
      }
      case "panel":
        return (
          <section
            className={`rounded-wiki flex flex-col gap-2 border p-3 ${
              panelVariantClass[String(block.content.variant)] ?? panelVariantClass.normal
            }`}
          >
            <input
              value={String(block.content.title ?? "")}
              onChange={(event) => {
                record("text", block.id);
                updateBlock(block.id, { content: { title: event.target.value } });
              }}
              placeholder={es.blocks.panelTitlePlaceholder}
              aria-label={es.blocks.panelTitlePlaceholder}
              className="text-wiki-header-fg placeholder:text-wiki-muted bg-transparent font-bold outline-none"
            />
            <div className="flex flex-col gap-1">
              {renderList(block.id, depth + 1)}
              {inner.length === 0 && emptySlot(block.id)}
            </div>
          </section>
        );
      case "columns":
        return (
          // LAY-08: en pantallas estrechas las columnas se apilan solas
          <div
            className="grid gap-4"
            style={{ gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 12rem), 1fr))" }}
          >
            {inner.map((column) => (
              <div key={column.id} className="flex min-w-0 flex-col gap-1">
                {renderList(column.id, depth + 1)}
                {(children.get(column.id) ?? []).length === 0 && emptySlot(column.id)}
              </div>
            ))}
          </div>
        );
      default:
        if (isSheetBlock(block.type)) {
          return (
            <SheetBlockEditor
              type={block.type}
              content={block.content}
              variables={variables}
              takenKeys={takenKeys}
              onChange={(patch, kind) => {
                record(kind === "typing" ? "text" : "structure", block.id);
                updateBlock(block.id, { content: patch });
              }}
            />
          );
        }
        return isTextBlock(block.type) ? (
          textLike(block, depth)
        ) : (
          <p className="border-wiki-border text-wiki-muted rounded-wiki border border-dashed p-2 text-xs">
            {es.blocks.soon(block.type)}
          </p>
        );
    }
  };

  const renderBlock = (block: EditorBlock, number: number | null, depth: number): ReactNode => {
    // Un bloque privado del diario (F6.2): solo su autor y el GM
    const isPrivate = block.visibility === "private";
    const ownVisibility: VisibilityValue =
      block.visibility === "private" || !block.visibility
        ? inheritedVisibility
        : { visibility: block.visibility, visibleTo: block.visibleTo ?? [] };
    const inheritLabel = block.parentId ? es.visibility.asContainer : es.visibility.asPage;
    // PERM-07: franja a la izquierda del color del tipo de visibilidad (con trama si es solo del GM)
    const restrictedClass =
      ownVisibility.visibility === "gm"
        ? "block-restricted block-restricted-gm"
        : ownVisibility.visibility === "custom"
          ? "block-restricted block-restricted-custom"
          : isPrivate
            ? "block-restricted block-restricted-private"
            : "";
    const variants =
      block.type === "panel"
        ? panelVariants
        : block.type === "callout"
          ? calloutVariants
          : undefined;
    return (
      <div
        key={block.id}
        id={`b-${block.id}`}
        data-block-row={block.id}
        className={`group relative flex items-start gap-2 ${depth === 0 ? "block-row-root" : ""} ${
          blockRowSpacing[block.type] ?? ""
        } ${dragId === block.id ? "opacity-40" : ""} ${
          drop?.id === block.id && drop.side !== "inside"
            ? drop.side === "before"
              ? "shadow-[inset_0_2px_0_var(--wiki-accent)]"
              : "shadow-[inset_0_-2px_0_var(--wiki-accent)]"
            : ""
        }`}
      >
        <BlockMenu
          type={block.type}
          open={menuFor === block.id}
          onToggle={() => setMenuFor((current) => (current === block.id ? null : block.id))}
          onTurnInto={(type) => turnInto(block.id, type)}
          {...(variants
            ? {
                variants,
                variant: String(block.content.variant ?? variants[0]),
                onVariant: (variant: string) => setVariant(block.id, variant),
              }
            : {})}
          {...(playerMode
            ? privateBlocks
              ? {
                  privateToggle: {
                    value: isPrivate,
                    onChange: (on: boolean) =>
                      setBlockVisibility(
                        block.id,
                        on ? { visibility: "private", visibleTo: [] } : inheritedVisibility,
                      ),
                  },
                }
              : {}
            : {
                visibility: {
                  value: ownVisibility,
                  groups: audiences,
                  inheritLabel: inheritLabel,
                  onChange: (value: VisibilityValue) => setBlockVisibility(block.id, value),
                },
              })}
          onDuplicate={() => duplicate(block.id)}
          onDelete={() => deleteFromMenu(block.id)}
          onGrab={(event) => {
            setMenuFor(null);
            grab(event, block.id);
          }}
          onAdd={() => addBelow(block.id)}
          compact={depth > 0}
        />
        <ListMarker
          type={block.type}
          number={number}
          checked={block.content.checked === true}
          onToggle={() => {
            record("structure");
            updateBlock(block.id, { content: { checked: block.content.checked !== true } });
          }}
        />
        <div
          className={`relative min-w-0 flex-1 ${restrictedClass} ${textBlockClass[block.type] ?? ""} ${
            block.type === "todo_item" && block.content.checked === true
              ? "text-wiki-muted line-through"
              : ""
          }`}
        >
          {body(block, depth)}
          {isPrivate && (
            <span
              role="img"
              className="absolute top-1 right-1 text-[var(--vis-private)]"
              title={playerMode ? es.journals.privateBlock : es.journals.privateBlockGm}
              aria-label={playerMode ? es.journals.privateBlock : es.journals.privateBlockGm}
            >
              <LockSimpleIcon size={12} />
            </span>
          )}
          {ownVisibility.visibility !== "all" && (
            <span className="absolute top-1 right-1">
              <VisibilityBadge
                value={ownVisibility}
                groups={audiences}
                inheritLabel={inheritLabel}
              />
            </span>
          )}
          {slash?.blockId === block.id && (
            <SlashMenu
              items={slashItems}
              selected={slash.selected}
              onPick={(item) => pickFromSlash(block.id, item)}
            />
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="flex flex-col">
      <div className="mb-2 flex min-h-6 flex-wrap items-center justify-end gap-x-3 gap-y-1">
        <SaveIndicator status={status} error={saveError} onRetry={() => void flush()} />
        <LinkHelper
          worldId={worldId}
          pageId={pageId}
          editorsInOrder={() =>
            readingOrder(blocksRef.current).flatMap(({ id }) => {
              const editor = editors.current.get(id);
              return editor ? [{ id, editor }] : [];
            })
          }
        />
        {!playerMode && (
          <SaveButton
            unsaved={localDirty || hasUnsaved}
            onSave={savePoint}
            shortcutSignal={saveShortcut}
          />
        )}
        <div className="flex gap-1">
          <IconButton label={es.blocks.undo} disabled={historySize.past === 0} onClick={undo}>
            <ArrowUUpLeftIcon size={14} />
          </IconButton>
          <IconButton label={es.blocks.redo} disabled={historySize.future === 0} onClick={redo}>
            <ArrowUUpRightIcon size={14} />
          </IconButton>
        </div>
      </div>
      <div className="flex flex-col gap-1" data-block-canvas>
        {renderList("", 0)}
      </div>
      <button
        type="button"
        aria-label={es.blocks.writeAtEnd}
        onClick={writeAtEnd}
        className="min-h-16 w-full cursor-text"
      />
    </div>
  );
}

function IconButton({
  label,
  disabled,
  onClick,
  children,
}: {
  label: string;
  disabled: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={onClick}
      className="text-wiki-muted hover:text-wiki-text hover:bg-wiki-panel rounded-wiki flex h-6 w-6 items-center justify-center disabled:opacity-30"
    >
      {children}
    </button>
  );
}

function ListMarker({
  type,
  number,
  checked,
  onToggle,
}: {
  type: string;
  number: number | null;
  checked: boolean;
  onToggle: () => void;
}) {
  if (type === "bulleted_item")
    return <span className="text-wiki-accent w-5 text-center select-none">•</span>;
  if (type === "numbered_item")
    return <span className="text-wiki-muted w-5 text-right select-none">{number}.</span>;
  if (type === "todo_item") {
    return (
      <input
        type="checkbox"
        checked={checked}
        onChange={onToggle}
        aria-label={es.blocks.todoToggle}
        className="accent-wiki-accent mt-1.5 w-5"
      />
    );
  }
  return null;
}

function SaveIndicator({
  status,
  error,
  onRetry,
}: {
  status: SaveStatus;
  error: string | null;
  onRetry: () => void;
}) {
  return (
    <p aria-live="polite" className="text-wiki-muted flex items-center gap-1 text-xs">
      {status === "saving" && (
        <>
          <CircleNotchIcon size={12} className="animate-spin" /> {es.blocks.saving}
        </>
      )}
      {status === "pending" && es.blocks.pending}
      {status === "saved" && (
        <>
          <CheckIcon size={12} /> {es.blocks.saved}
        </>
      )}
      {status === "error" && (
        <span className="text-wiki-danger flex items-center gap-1">
          <CloudSlashIcon size={12} /> {error ?? es.blocks.saveFailed}
          <button type="button" onClick={onRetry} className="underline">
            {es.blocks.retry}
          </button>
        </span>
      )}
    </p>
  );
}
