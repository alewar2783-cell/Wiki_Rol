"use client";

import { useId, useState } from "react";
import { CopyIcon } from "@/components/icons/copy";
import { es } from "@/i18n/es";
import { ABILITIES_MODULE, OBJECTS_MODULE, type SheetDefinition } from "@/lib/sheets/definition";
import type { SheetTemplate } from "@/server/queries/sheets";
import { copyModule, type ModuleCopy, moduleCopyBlock } from "./template-draft";

type Outcome = { label: string; moduleKey: string; result: ModuleCopy };

const select =
  "border-wiki-border bg-wiki-bg rounded-wiki min-w-0 max-w-full border px-1.5 py-0.5 text-sm disabled:opacity-60 pointer-coarse:min-h-11";

/** Qué pasó al copiar: las claves que cambiaron y los campos que le faltan a esta plantilla. */
export function CopyModuleOutcome({ label, moduleKey, result }: Outcome) {
  const t = es.sheets.copyModule;
  if (!result.ok) {
    return (
      <p role="alert" className="text-wiki-danger text-sm">
        {t.errors[result.reason]}
      </p>
    );
  }
  const { renamed, missing } = result;
  return (
    <div role="status" className="flex flex-col gap-1 text-sm">
      <p>{t.done(label)}</p>
      {renamed.length > 0 && (
        <p className="text-wiki-muted">
          {t.renamed(renamed.map((one) => `${one.label} (${one.from} → ${one.to})`).join(", "))}
        </p>
      )}
      {missing.length > 0 && (
        <p className="text-wiki-warning">
          {t.missing(
            missing
              .map((one) => (one.label === one.key ? one.key : `${one.label} (${one.key})`))
              .join(", "),
          )}
        </p>
      )}
      {(moduleKey === OBJECTS_MODULE || moduleKey === ABILITIES_MODULE) && (
        <p className="text-wiki-muted">{t.listsStay}</p>
      )}
    </div>
  );
}

/** «Copiar módulo de otra plantilla»: elige plantilla y módulo, y lo suma al borrador sin guardar. */
export function CopyModule({
  draft,
  template,
  templates,
  onCopy,
}: {
  draft: SheetDefinition;
  /** La que se está editando. */
  template: SheetTemplate;
  templates: SheetTemplate[];
  onCopy: (next: SheetDefinition) => void;
}) {
  const t = es.sheets.copyModule;
  const panelId = useId();
  const [open, setOpen] = useState(false);
  const [sourceId, setSourceId] = useState("");
  const [moduleKey, setModuleKey] = useState("");
  const [outcome, setOutcome] = useState<Outcome | null>(null);

  const others = templates.filter((other) => other.id !== template.id);
  const source = others.find((other) => other.id === sourceId);
  const chosen = source?.definition.modules.find((module) => module.key === moduleKey);

  const copy = () => {
    if (!source || !chosen) return;
    const result = copyModule({
      draft,
      kind: template.kind,
      saved: template.definition,
      source: source.definition,
      moduleKey,
    });
    if (result.ok) {
      onCopy(result.draft);
      setModuleKey("");
    }
    setOutcome({ label: chosen.label, moduleKey, result });
  };

  return (
    <div className="flex flex-col gap-2">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen(!open)}
        className="text-wiki-link flex items-center gap-1 self-start text-sm hover:underline"
      >
        <CopyIcon size={14} aria-hidden /> {t.open}
      </button>
      <div
        id={panelId}
        hidden={!open}
        className="border-wiki-border rounded-wiki flex flex-col gap-2 border p-2 [&[hidden]]:hidden"
      >
        {others.length === 0 ? (
          <p className="text-wiki-muted text-sm">{t.onlyOne}</p>
        ) : (
          <>
            <p className="text-wiki-muted text-xs">{t.hint}</p>
            <div className="flex flex-wrap items-end gap-2">
              <label className="flex min-w-0 flex-col gap-0.5 text-sm">
                {t.template}
                <select
                  value={source ? sourceId : ""}
                  onChange={(event) => {
                    setSourceId(event.target.value);
                    setModuleKey("");
                    setOutcome(null);
                  }}
                  className={select}
                >
                  <option value="">{t.choose}</option>
                  {(["character", "mini"] as const).map((kind) => {
                    const list = others.filter((other) => other.kind === kind);
                    return list.length === 0 ? null : (
                      <optgroup
                        key={kind}
                        label={
                          kind === "mini"
                            ? es.sheets.templates.minis
                            : es.sheets.templates.characters
                        }
                      >
                        {list.map((other) => (
                          <option key={other.id} value={other.id}>
                            {other.name}
                          </option>
                        ))}
                      </optgroup>
                    );
                  })}
                </select>
              </label>
              <label className="flex min-w-0 flex-col gap-0.5 text-sm">
                {t.module}
                <select
                  disabled={!source}
                  value={chosen ? moduleKey : ""}
                  onChange={(event) => setModuleKey(event.target.value)}
                  className={select}
                >
                  <option value="">{t.choose}</option>
                  {source?.definition.modules.map((module) => {
                    const block = moduleCopyBlock(draft, template.kind, module.key);
                    return (
                      <option key={module.key} value={module.key} disabled={block !== null}>
                        {block ? `${module.label} (${t.blocked[block]})` : module.label}
                      </option>
                    );
                  })}
                </select>
              </label>
              <button type="button" disabled={!chosen} onClick={copy} className="btn btn-sm">
                {t.copy}
              </button>
            </div>
          </>
        )}
        {outcome && <CopyModuleOutcome {...outcome} />}
      </div>
    </div>
  );
}
