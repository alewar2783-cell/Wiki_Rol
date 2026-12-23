"use client";

import { withZeros } from "@/lib/sheets/import/build-file";
import { useRef, useState } from "react";
import { buildDocSheet, looksLikeSheetFile } from "@/lib/doc-import/build";
import { docxToMarkdown, isDocx } from "@/lib/doc-import/docx";
import { isNotionExport, isZipFile, looksBinary } from "@/lib/notion-import/detect";
import { isObsidianVault } from "@/lib/obsidian-import/vault";
import { ExportTooBigError, readFolder, readZip } from "@/lib/notion-import/read";
import type { Entry } from "@/lib/notion-import/types";
import { listNotionImports, type NotionImportItem } from "@/server/actions/notion-import";
import { NotionImport } from "./notion-import";
import { es } from "@/i18n/es";
import { esNotionImport } from "@/i18n/notion-import";
import { esSheetImport } from "@/i18n/sheet-import";
import { reviewNote } from "@/lib/sheets/import/describe";
import { IMPORT_LIMITS } from "@/lib/sheets/import/format";
import { importErrorMessage } from "@/lib/sheets/import/messages";
import {
  type Batch,
  batchPayload,
  defaultPicks,
  type Payload,
  type Plan,
  savePayload,
  splitIntoBatches,
} from "@/lib/sheets/import/plan";
import {
  type ImportTarget,
  type ParsedImport,
  parseAiResponse,
} from "@/lib/sheets/import/validate";
import {
  importSheet,
  type ImportHistoryItem,
  listSheetImports,
  previewSheetImport,
  undoSheetImport,
} from "@/server/actions/sheet-import";
import { DocAbilities, useDocAbilities } from "./doc-abilities";
import { ImportView, type ReviewItem } from "./import-view";

// «Importar desde mi IA»: pega o sube lo que devolvió la IA, mira qué cambia, importa por tandas y
// deshace. La validación del navegador es para avisar mejor; la que manda es la de la base.

const t = esSheetImport;

type Loaded = {
  parsed: ParsedImport;
  batches: Batch[];
  at: number;
  name: string | null;
};

/** Las líneas que la IA escribió mal o que no son de esta ficha: solo se muestran en la primera tanda. */
function clientReview(parsed: ParsedImport, at: number): ReviewItem[] {
  if (at !== 0) return [];
  const items: ReviewItem[] = [];
  parsed.values.forEach((line, index) => {
    if (line.invalid)
      items.push({
        id: `cv:${index}`,
        name: line.key,
        reason: t.reasons.invalido,
        raw: { [line.key]: line.raw },
      });
  });
  parsed.unknownEntries.forEach((entry, index) => {
    items.push({
      id: `cu:${index}`,
      name: entry.key,
      reason: t.reasons.desconocido,
      raw: { [entry.key]: entry.raw },
    });
  });
  parsed.newFields.forEach((line, index) => {
    if (line.invalid)
      items.push({
        id: `cn:${index}`,
        name: line.name || t.groups.created,
        reason: t.reasons.invalido,
        raw: line.raw,
      });
  });
  parsed.objects.forEach((line, index) => {
    if (line.invalid)
      items.push({
        id: `co:${index}`,
        name: line.name || t.groups.objects,
        reason: t.reasons.objeto_invalido,
        raw: line.raw,
      });
  });
  return items;
}

/** Lo que la base dejó aparte en esta tanda (no frena el resto). */
function planReview(plan: Plan, payload: Payload): ReviewItem[] {
  const items: ReviewItem[] = [];
  const reason = (motivo: string | undefined) =>
    (motivo && motivo in t.reasons ? t.reasons[motivo as keyof typeof t.reasons] : null) ??
    t.reasons.formato;
  for (const line of plan.valores) {
    if (line.estado === "revisar" || line.estado === "no_reconocido")
      items.push({
        id: `pv:${line.clave}`,
        name: line.nombre ?? line.clave,
        reason: line.estado === "no_reconocido" ? t.reasons.desconocido : reason(line.motivo),
        raw: { [line.clave]: payload.valores[line.clave] },
      });
  }
  for (const line of plan.nuevos) {
    if (line.estado === "revisar" || line.estado === "no_reconocido")
      items.push({
        id: `pn:${line.indice}`,
        name: line.nombre ?? t.groups.created,
        reason: reason(line.motivo),
        raw: payload.nuevos[line.indice],
      });
  }
  for (const line of plan.notas) {
    if (line.estado === "revisar" || line.estado === "no_reconocido")
      items.push({
        id: `pt:${line.indice}`,
        name: line.titulo || t.groups.notes,
        reason: reason(line.motivo),
        raw: payload.notas[line.indice],
      });
  }
  for (const line of plan.objetos) {
    if (line.estado === "revisar" || line.estado === "no_reconocido")
      items.push({
        id: `po:${line.indice}`,
        name: line.nombre ?? t.groups.objects,
        reason: reason(line.motivo),
        raw: payload.objetos?.[line.indice],
      });
  }
  return items;
}

export function ImportScreen({
  worldSlug,
  worldId,
  sheetId,
  targets,
  initialHistory,
  initialNotion,
  abilityNames,
  imagesMode = false,
}: {
  worldSlug: string;
  worldId: string;
  sheetId: string;
  targets: ImportTarget[];
  initialHistory: ImportHistoryItem[];
  initialNotion: NotionImportItem[];
  /** Las habilidades que la ficha ya tiene: no se vuelven a agregar. */
  abilityNames: string[];
  /** Se abrió desde «Traer imágenes que faltan». */
  imagesMode?: boolean;
}) {
  // Si lo que se sube es una descarga de Notion, se sigue por el camino de la mudanza
  const [notionEntries, setNotionEntries] = useState<Entry[] | null>(null);
  const [moveSource, setMoveSource] = useState<"notion" | "obsidian">("notion");
  const [notionItems, setNotionItems] = useState(initialNotion);
  const [notionKey, setNotionKey] = useState(0);
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<"preview" | "import" | "undo" | null>(null);
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [plan, setPlan] = useState<Plan | null>(null);
  const [payload, setPayload] = useState<Payload | null>(null);
  const [picks, setPicks] = useState<Set<string>>(new Set());
  const [review, setReview] = useState<ReviewItem[]>([]);
  const [reviewPicks, setReviewPicks] = useState<Set<string>>(new Set());
  const [result, setResult] = useState<{
    fields: number;
    created: number;
    notes: number;
    objects: number;
  } | null>(null);
  const [history, setHistory] = useState(initialHistory);
  const [undone, setUndone] = useState(false);
  const [visible, setVisible] = useState<Record<string, number>>({});
  // El identificador de la importación en curso: un doble toque o un reintento no duplica
  const pendingId = useRef<string | null>(null);
  const docAbilities = useDocAbilities({ worldSlug, sheetId, existing: abilityNames });

  /** Del texto de una ficha al archivo que se importa; las habilidades encontradas van aparte. */
  function fromDocument(content: string): string {
    const doc = buildDocSheet(content, sheetId);
    docAbilities.load(doc.abilities);
    return JSON.stringify(withZeros(doc.file, targets), null, 2);
  }

  function reset() {
    docAbilities.load([]);
    setText("");
    setError(null);
    setLoaded(null);
    setPlan(null);
    setPayload(null);
    setResult(null);
    setReview([]);
    setReviewPicks(new Set());
    setVisible({});
    pendingId.current = null;
  }

  /** Pide la vista previa de una tanda a la base y arma la pantalla. */
  async function showBatch(next: Loaded) {
    setBusy("preview");
    setError(null);
    const batch = next.batches[next.at];
    if (!batch) return;
    const body = batchPayload(batch);
    try {
      const outcome = await previewSheetImport({ worldSlug, sheetId, payload: body });
      if (!outcome.ok) {
        setError(outcome.error);
        return;
      }
      setLoaded(next);
      setPlan(outcome.plan);
      setPayload(body);
      setPicks(defaultPicks(outcome.plan));
      setHistory(outcome.history);
      setReview([...clientReview(next.parsed, next.at), ...planReview(outcome.plan, body)]);
      setReviewPicks(new Set());
      setResult(null);
      setUndone(false);
      setVisible({});
      pendingId.current = null;
    } catch {
      setError(t.errors.generic);
    } finally {
      setBusy(null);
    }
  }

  async function onPreview(source: string = text) {
    if (source.trim() === "") {
      setError(t.errors.empty);
      return;
    }
    // Texto de una ficha pegado (sin las llaves de la IA): se arma el archivo igual que con un .docx
    if (!looksLikeSheetFile(source) && !/^\s*(```|\{)/.test(source)) {
      source = fromDocument(source);
      setText(source);
    }
    const parsed = parseAiResponse(source, { sheetId, targets });
    if (!parsed.ok) {
      setError(importErrorMessage(parsed, es.sheetAi.errors));
      return;
    }
    const batches = splitIntoBatches(parsed.value);
    await showBatch({ parsed: parsed.value, batches, at: 0, name: parsed.value.batch });
  }

  /** Una descarga de Notion (comprimida o carpeta): se reconoce sola. */
  async function openNotion(read: () => Promise<Entry[]>) {
    setError(null);
    try {
      const entries = await read();
      // Notion deja códigos largos en los nombres; una bóveda de Obsidian, sus [[enlaces]] y encabezados
      if (isNotionExport(entries)) setMoveSource("notion");
      else if (isObsidianVault(entries)) setMoveSource("obsidian");
      else {
        setError(esNotionImport.notNotion);
        return;
      }
      setNotionEntries(entries);
    } catch (cause) {
      setError(
        cause instanceof ExportTooBigError ? esNotionImport.tooBig : esNotionImport.readFailed,
      );
    }
  }

  async function closeNotion() {
    setNotionEntries(null);
    setNotionItems(await listNotionImports({ worldSlug, sheetId }));
    setNotionKey((key) => key + 1);
  }

  async function onFile(file: File) {
    const head = new Uint8Array(await file.slice(0, 4).arrayBuffer());
    if (isZipFile(file, head)) {
      // Un .docx también es un .zip: se lee como ficha de texto, no como descarga de Notion
      if (/\.docx$/i.test(file.name) || isDocx(new Uint8Array(await file.arrayBuffer()))) {
        setError(null);
        try {
          const json = fromDocument(docxToMarkdown(new Uint8Array(await file.arrayBuffer())));
          setText(json);
          await onPreview(json);
        } catch {
          setError(es.docImport.readFailed);
        }
        return;
      }
      await openNotion(async () => readZip(new Uint8Array(await file.arrayBuffer())));
      return;
    }
    setError(null);
    if (file.size > IMPORT_LIMITS.fileBytes) {
      setError(es.sheetAi.errors.too_big);
      return;
    }
    try {
      const content = await file.text();
      // Un archivo comprimido o con bytes raros nunca se pega como texto
      if (looksBinary(content)) {
        setError(esNotionImport.readFailed);
        return;
      }
      if (!looksLikeSheetFile(content) && /\.(txt|md|markdown)$/i.test(file.name)) {
        const json = fromDocument(content);
        setText(json);
        await onPreview(json);
        return;
      }
      docAbilities.load([]);
      setText(content);
    } catch {
      setError(t.errors.read);
    }
  }

  async function onApply() {
    if (!plan || !payload || !loaded) return;
    setBusy("import");
    setError(null);
    pendingId.current ??= crypto.randomUUID();
    const body = savePayload(payload, plan, picks);
    // Las líneas dudosas que la persona quiso conservar van a Notas, sin perder nada
    const extra = review
      .filter((item) => reviewPicks.has(item.id))
      .flatMap((item) => reviewNote(t.noteTitle(item.name), item.raw));
    body.notas.push(...extra.map((note) => ({ titulo: note.title, texto: note.text })));
    try {
      const outcome = await importSheet({
        worldSlug,
        sheetId,
        importId: pendingId.current,
        payload: body,
      });
      if (!outcome.ok) {
        pendingId.current = null;
        // La ficha cambió o una línea ya no entra: se rehace la vista previa y se explica por qué
        if (outcome.stale) await showBatch(loaded);
        setError(outcome.error);
        return;
      }
      pendingId.current = null;
      setResult({
        fields: outcome.fields,
        created: outcome.created,
        notes: outcome.notes,
        objects: outcome.objects,
      });
      setUndone(false);
      setPlan(null);
      if (loaded.at + 1 >= loaded.batches.length) await docAbilities.send();
      setHistory(await listSheetImports({ worldSlug, sheetId }));
    } catch {
      // Sin respuesta: se conserva el identificador, así un reintento no duplica
      setError(t.errors.generic);
    } finally {
      setBusy(null);
    }
  }

  async function onNext() {
    if (!loaded) return;
    const at = loaded.at + 1;
    if (at >= loaded.batches.length) return;
    await showBatch({ ...loaded, at });
  }

  async function onUndo(importId: string) {
    setBusy("undo");
    setError(null);
    try {
      const outcome = await undoSheetImport({ worldSlug, sheetId, importId });
      if (!outcome.ok) {
        setError(outcome.error);
        return;
      }
      setHistory(outcome.history);
      setUndone(true);
      // Si se deshizo la tanda de recién, se vuelve a ver la vista previa de esa tanda
      if (result && loaded) {
        setResult(null);
        await showBatch(loaded);
        setUndone(true);
      }
    } catch {
      setError(t.errors.generic);
    } finally {
      setBusy(null);
    }
  }

  const toggle = (set: Set<string>, id: string) => {
    const next = new Set(set);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    return next;
  };

  if (notionEntries) {
    return (
      <div className="flex flex-col gap-4">
        <h2 className="font-display text-lg">
          {moveSource === "obsidian" ? esNotionImport.obsidian.title : esNotionImport.title}
        </h2>
        <NotionImport
          key={notionKey}
          worldSlug={worldSlug}
          worldId={worldId}
          sheetId={sheetId}
          entries={notionEntries}
          source={moveSource}
          imagesOnly={imagesMode && moveSource === "obsidian"}
          onSheet={(file) => {
            const fileText = JSON.stringify(withZeros(file, targets), null, 2);
            // La ficha de Obsidian sigue por la pantalla de siempre: se ve qué cambia antes de guardar
            void closeNotion();
            setText(fileText);
            void onPreview(fileText);
          }}
          initialItems={notionItems}
          onClose={closeNotion}
        />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <ImportView
        text={text}
        error={error}
        busy={busy}
        batch={loaded ? { at: loaded.at, total: loaded.batches.length, name: loaded.name } : null}
        plan={plan}
        picks={picks}
        review={review}
        reviewPicks={reviewPicks}
        result={result}
        hasNext={loaded ? loaded.at + 1 < loaded.batches.length : false}
        history={history}
        undone={undone}
        onText={setText}
        onFile={onFile}
        onPreview={() => onPreview()}
        onClear={reset}
        onTogglePick={(id) => setPicks((current) => toggle(current, id))}
        onToggleReview={(id) => setReviewPicks((current) => toggle(current, id))}
        onApply={onApply}
        onNext={onNext}
        onUndo={onUndo}
        visible={visible}
        onMore={(group) =>
          setVisible((current) => ({ ...current, [group]: (current[group] ?? 30) + 30 }))
        }
      />
      <DocAbilities state={docAbilities} disabled={busy !== null} />
      <div>
        <label className="text-wiki-link cursor-pointer text-sm hover:underline">
          {esNotionImport.folderLink}
          <input
            type="file"
            className="sr-only"
            multiple
            {...{ webkitdirectory: "" }}
            onChange={(event) => {
              const files = Array.from(event.target.files ?? []);
              event.target.value = "";
              if (files.length) void openNotion(() => readFolder(files));
            }}
          />
        </label>
      </div>
      {notionItems.length > 0 && (
        <NotionImport
          key={notionKey}
          worldSlug={worldSlug}
          worldId={worldId}
          sheetId={sheetId}
          entries={null}
          initialItems={notionItems}
          onClose={closeNotion}
        />
      )}
    </div>
  );
}
