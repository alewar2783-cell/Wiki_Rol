"use client";

import { FileTextIcon } from "@/components/icons/file-text";
import { TrashIcon } from "@/components/icons/trash";
import { useState, useTransition } from "react";
import { PageIconInWorld } from "@/components/pages/page-icon-in-world";
import { es } from "@/i18n/es";
import { hasPageIcon } from "@/lib/theme/page-icon";
import { deleteTemplate, renameTemplate } from "@/server/actions/templates";

// Ajustes del mundo: las plantillas (cambiar el nombre o borrarlas). Se crean desde una página.
export function TemplatesList({
  templates,
}: {
  templates: { id: string; name: string; icon: string | null }[];
}) {
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const run = (action: () => Promise<{ error: string | null }>) =>
    startTransition(async () => setError((await action()).error));

  if (templates.length === 0) {
    return <p className="text-wiki-muted text-sm">{es.templates.empty}</p>;
  }
  return (
    <div className={`flex flex-col gap-2 ${pending ? "opacity-70" : ""}`}>
      <ul className="flex flex-col gap-2">
        {templates.map((template) => (
          <li key={template.id} className="flex items-center gap-2">
            <span aria-hidden className="flex w-5 justify-center">
              {hasPageIcon(template.icon) ? (
                <PageIconInWorld icon={template.icon} />
              ) : (
                <FileTextIcon size={16} className="text-wiki-muted" />
              )}
            </span>
            <input
              key={template.name}
              defaultValue={template.name}
              maxLength={80}
              aria-label={`${es.templates.rename}: ${template.name}`}
              onBlur={(event) => {
                const name = event.target.value;
                if (name.trim() && name !== template.name) {
                  run(() => renameTemplate(template.id, name));
                }
              }}
              className="border-wiki-border bg-wiki-bg rounded-wiki min-w-0 flex-1 border px-2 py-1 text-sm"
            />
            <button
              type="button"
              aria-label={`${es.templates.deleteLabel}: ${template.name}`}
              onClick={() => {
                if (window.confirm(es.templates.delete(template.name))) {
                  run(() => deleteTemplate(template.id));
                }
              }}
              className="text-wiki-muted hover:text-wiki-danger"
            >
              <TrashIcon size={14} />
            </button>
          </li>
        ))}
      </ul>
      {error && <p className="text-wiki-danger text-xs">{error}</p>}
    </div>
  );
}
