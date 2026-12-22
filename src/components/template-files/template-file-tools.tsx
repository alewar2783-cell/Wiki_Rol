"use client";

import { useEffect, useState, useTransition } from "react";
import { SheetDialog } from "@/components/character-sheet/sheet-dialog";
import { DownloadSimpleIcon } from "@/components/icons/download-simple";
import { UploadSimpleIcon } from "@/components/icons/upload-simple";
import { settingsSelect } from "@/components/settings/parts";
import { es } from "@/i18n/es";
import {
  MAX_TEMPLATE_FILE_BYTES,
  MAX_TEMPLATES_PER_FILE,
  TEMPLATE_FILE_NAME,
} from "@/lib/template-files/limits";
import type { TemplateKind } from "@/lib/templates/kinds";
import {
  exportTemplates,
  type ImportOutcome,
  type ImportPreviewEntry,
  importTemplates,
  listOtherWorldTemplates,
  type OtherWorld,
  previewTemplateImport,
  type TemplateSource,
} from "@/server/actions/template-files";
import { ImportPreview } from "./import-preview";

const t = es.templateFiles;

type Choice = OtherWorld["templates"][number];

function downloadText(name: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: "application/json" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

const Problem = ({ children }: { children: string | null }) =>
  children && (
    <p role="alert" className="text-wiki-danger text-sm">
      {children}
    </p>
  );

/** Un pedido al servidor a la vez, con su error. Si la red falla, lo dice en vez de romper la pantalla. */
function useRequest() {
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const run = <T extends object>(
    task: () => Promise<({ ok: true } & T) | { ok: false; error: string }>,
    done: (result: T) => void,
  ) =>
    startTransition(async () => {
      setError(null);
      try {
        const result = await task();
        if (result.ok) done(result);
        else setError(result.error);
      } catch {
        setError(t.errors.generic);
      }
    });
  return { error, setError, pending, run };
}

/** Las plantillas para elegir y, aparte, la casilla de los textos (apagada: pueden tener secretos). */
function Chooser({
  choices,
  chosen,
  onChosen,
  texts,
  onTexts,
}: {
  choices: readonly Choice[];
  chosen: ReadonlySet<string>;
  onChosen: (next: Set<string>) => void;
  texts: boolean;
  onTexts: (on: boolean) => void;
}) {
  return (
    <>
      <fieldset className="flex flex-col gap-1.5 text-sm">
        <legend className="t-label mb-1">{t.choose}</legend>
        {choices.map((one) => (
          <label key={one.id} className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={chosen.has(one.id)}
              onChange={(event) => {
                const next = new Set(chosen);
                if (event.target.checked) next.add(one.id);
                else next.delete(one.id);
                onChosen(next);
              }}
            />
            <span className="min-w-0 break-words">{one.name}</span>
            <span className="text-wiki-muted shrink-0 text-xs">{one.type}</span>
          </label>
        ))}
      </fieldset>
      <label className="flex items-start gap-2 text-sm">
        <input
          type="checkbox"
          className="mt-1"
          checked={texts}
          onChange={(event) => onTexts(event.target.checked)}
        />
        <span>
          {t.texts}
          {texts && <span className="text-wiki-warning block text-xs">{t.textsWarning}</span>}
        </span>
      </label>
      {chosen.size > MAX_TEMPLATES_PER_FILE && <Problem>{t.problems.tooMany}</Problem>}
    </>
  );
}

const canSend = (chosen: ReadonlySet<string>) =>
  chosen.size > 0 && chosen.size <= MAX_TEMPLATES_PER_FILE;

function ExportPanel({ worldSlug, templates }: { worldSlug: string; templates: Choice[] }) {
  const [chosen, setChosen] = useState<Set<string>>(new Set());
  const [texts, setTexts] = useState(false);
  const [done, setDone] = useState(false);
  const { error, pending, run } = useRequest();
  return (
    <>
      <p className="text-wiki-muted text-[12.5px]">{t.exportHint}</p>
      <Chooser
        choices={templates}
        chosen={chosen}
        onChosen={(next) => {
          setDone(false);
          setChosen(next);
        }}
        texts={texts}
        onTexts={(on) => {
          setDone(false);
          setTexts(on);
        }}
      />
      <Problem>{error}</Problem>
      {done && (
        <p role="status" className="text-sm">
          {t.downloaded}
        </p>
      )}
      <button
        type="button"
        disabled={pending || !canSend(chosen)}
        onClick={() =>
          run(
            () => exportTemplates({ worldSlug, templateIds: [...chosen], texts }),
            ({ text }) => {
              downloadText(TEMPLATE_FILE_NAME, text);
              setDone(true);
            },
          )
        }
        className="btn btn-primary self-end"
      >
        <DownloadSimpleIcon size={16} aria-hidden /> {t.download}
      </button>
    </>
  );
}

/** El segundo paso de «Importar» y de «Traer»: la vista previa, la confirmación y el resultado. */
function ReviewPanel({
  worldSlug,
  source,
  entries,
  onBack,
  onClose,
}: {
  worldSlug: string;
  source: TemplateSource;
  entries: ImportPreviewEntry[];
  onBack: () => void;
  onClose: () => void;
}) {
  const [picks, setPicks] = useState(
    () => new Set(entries.flatMap((entry, index) => (entry.ok ? [index] : []))),
  );
  const [result, setResult] = useState<ImportOutcome | null>(null);
  const { error, pending, run } = useRequest();

  if (result) {
    return (
      <>
        <div role="status" className="flex flex-col gap-1 text-sm">
          {result.created.length > 0 && <p>{t.created(result.created.join(", "))}</p>}
          {result.failed.length > 0 && (
            <p className="text-wiki-danger">{t.failed(result.failed.join(", "))}</p>
          )}
          {result.leftover.length > 0 && (
            <p className="text-wiki-danger">{t.leftover(result.leftover.join(", "))}</p>
          )}
        </div>
        <button type="button" onClick={onClose} className="btn self-end">
          {t.close}
        </button>
      </>
    );
  }
  return (
    <>
      <ImportPreview
        entries={entries}
        picks={picks}
        onToggle={(index, on) => {
          const next = new Set(picks);
          if (on) next.add(index);
          else next.delete(index);
          setPicks(next);
        }}
      />
      <Problem>{error}</Problem>
      <div className="flex flex-wrap justify-end gap-2">
        <button type="button" disabled={pending} onClick={onBack} className="btn btn-quiet">
          {t.back}
        </button>
        <button
          type="button"
          disabled={pending || picks.size === 0}
          onClick={() =>
            run<ImportOutcome>(
              () => importTemplates({ worldSlug, source, picks: [...picks] }),
              setResult,
            )
          }
          className="btn btn-primary"
        >
          {t.add(picks.size)}
        </button>
      </div>
    </>
  );
}

type Review = { source: TemplateSource; entries: ImportPreviewEntry[] };

function ImportPanel({ worldSlug, onClose }: { worldSlug: string; onClose: () => void }) {
  const [review, setReview] = useState<Review | null>(null);
  const { error, setError, pending, run } = useRequest();
  if (review) {
    return (
      <ReviewPanel
        worldSlug={worldSlug}
        {...review}
        onBack={() => setReview(null)}
        onClose={onClose}
      />
    );
  }
  const choose = (file: File | undefined) => {
    if (!file) return;
    if (file.size > MAX_TEMPLATE_FILE_BYTES) return setError(t.problems.tooBig);
    run(
      async () => {
        const source: TemplateSource = { from: "file", text: await file.text() };
        const result = await previewTemplateImport({ worldSlug, source });
        return result.ok ? { ...result, source } : result;
      },
      ({ entries, source }) => setReview({ entries, source }),
    );
  };
  return (
    <>
      <p className="text-wiki-muted text-[12.5px]">{t.importHint}</p>
      <label className="flex flex-col gap-1.5 text-sm">
        <span className="t-label">{t.file}</span>
        <input
          type="file"
          accept=".json,application/json"
          disabled={pending}
          onChange={(event) => {
            choose(event.target.files?.[0]);
            // (elegir otra vez el mismo archivo, ya corregido, tiene que volver a leerlo)
            event.target.value = "";
          }}
        />
      </label>
      {pending && <p className="text-wiki-muted text-sm">{t.reading}</p>}
      <Problem>{error}</Problem>
    </>
  );
}

function BringPanel({ worldSlug, onClose }: { worldSlug: string; onClose: () => void }) {
  const [worlds, setWorlds] = useState<OtherWorld[] | null>(null);
  const [slug, setSlug] = useState("");
  const [chosen, setChosen] = useState<Set<string>>(new Set());
  const [texts, setTexts] = useState(false);
  const [review, setReview] = useState<Review | null>(null);
  const { error, setError, pending, run } = useRequest();

  useEffect(() => {
    let live = true;
    listOtherWorldTemplates(worldSlug).then(
      (result) => {
        if (!live) return;
        if (result.ok) setWorlds(result.worlds);
        else setError(result.error);
      },
      () => live && setError(t.errors.generic),
    );
    return () => {
      live = false;
    };
  }, [worldSlug, setError]);

  if (review) {
    return (
      <ReviewPanel
        worldSlug={worldSlug}
        {...review}
        onBack={() => setReview(null)}
        onClose={onClose}
      />
    );
  }
  const world = worlds?.find((one) => one.slug === slug) ?? worlds?.[0];
  return (
    <>
      <p className="text-wiki-muted text-[12.5px]">{t.bringHint}</p>
      {!worlds && !error && <p className="text-wiki-muted text-sm">{t.loading}</p>}
      {worlds?.length === 0 && <p className="text-sm">{t.noWorlds}</p>}
      {world && (
        <>
          <label className="flex flex-col gap-1.5 text-sm">
            <span className="t-label">{t.world}</span>
            <select
              value={world.slug}
              onChange={(event) => {
                setSlug(event.target.value);
                setChosen(new Set());
              }}
              className={settingsSelect}
            >
              {worlds?.map((one) => (
                <option key={one.slug} value={one.slug}>
                  {one.name}
                </option>
              ))}
            </select>
          </label>
          <Chooser
            choices={world.templates}
            chosen={chosen}
            onChosen={setChosen}
            texts={texts}
            onTexts={setTexts}
          />
          <button
            type="button"
            disabled={pending || !canSend(chosen)}
            onClick={() => {
              const source: TemplateSource = {
                from: "world",
                slug: world.slug,
                templateIds: [...chosen],
                texts,
              };
              run(
                () => previewTemplateImport({ worldSlug, source }),
                ({ entries }) => setReview({ entries, source }),
              );
            }}
            className="btn btn-primary self-end"
          >
            {t.review}
          </button>
        </>
      )}
      <Problem>{error}</Problem>
    </>
  );
}

/** Los botones de Ajustes > Plantillas para sacar, meter y traer plantillas, de ficha o de página. */
export function TemplateFileTools({
  worldSlug,
  sheets,
  pages,
}: {
  worldSlug: string;
  sheets: readonly { id: string; name: string; kind: "character" | "mini" }[];
  pages: readonly { id: string; name: string; kind: TemplateKind }[];
}) {
  const templates: Choice[] = [
    ...sheets.map(({ id, name, kind }) => ({ id, name, type: t.kinds[kind] })),
    ...pages.map(({ id, name, kind }) => ({
      id,
      name,
      type: t.pageKind(es.pageTemplates.kinds[kind]),
    })),
  ];
  const [open, setOpen] = useState<"export" | "import" | "bring" | null>(null);
  const close = () => setOpen(null);
  // Escape cierra esta ventana, no la de Ajustes que está atrás (escucha en `document`). Va en la captura porque el foco
  // puede haber quedado fuera de la ventana: el botón que se tocó se deshabilita mientras responde el servidor
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") event.stopPropagation();
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [open]);
  const titles = { export: t.exportTitle, import: t.importTitle, bring: t.bringTitle };
  return (
    <div role="group" aria-label={t.toolbar} className="flex flex-wrap gap-2">
      <button type="button" onClick={() => setOpen("bring")} className="btn btn-sm">
        {t.bring}
      </button>
      <button type="button" onClick={() => setOpen("import")} className="btn btn-sm">
        <UploadSimpleIcon size={14} aria-hidden /> {t.import}
      </button>
      <button type="button" onClick={() => setOpen("export")} className="btn btn-sm">
        <DownloadSimpleIcon size={14} aria-hidden /> {t.export}
      </button>
      {open && (
        <SheetDialog title={titles[open]} onClose={close}>
          {open === "export" && <ExportPanel worldSlug={worldSlug} templates={templates} />}
          {open === "import" && <ImportPanel worldSlug={worldSlug} onClose={close} />}
          {open === "bring" && <BringPanel worldSlug={worldSlug} onClose={close} />}
        </SheetDialog>
      )}
    </div>
  );
}
