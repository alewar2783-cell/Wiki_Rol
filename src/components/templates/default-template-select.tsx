"use client";

import { useState, useTransition } from "react";
import { es } from "@/i18n/es";
import { iconPrefix } from "@/lib/theme/page-icon";
import { setDefaultTemplate } from "@/server/actions/templates";

// Herramientas del GM en una colección: con qué plantilla nacen sus entradas nuevas (TPL-04).
export function DefaultTemplateSelect({
  collectionId,
  value,
  templates,
}: {
  collectionId: string;
  value: string | null;
  templates: { id: string; name: string; icon: string | null }[];
}) {
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  return (
    <label className="flex flex-col gap-1 text-sm">
      <span className="font-bold">{es.templates.defaultForCollection}</span>
      <select
        defaultValue={value ?? ""}
        disabled={pending}
        onChange={(event) => {
          const templateId = event.target.value || null;
          startTransition(async () =>
            setError((await setDefaultTemplate(collectionId, templateId)).error),
          );
        }}
        className="border-wiki-border bg-wiki-bg rounded-wiki self-start border px-2 py-1"
      >
        <option value="">{es.templates.none}</option>
        {templates.map((template) => (
          <option key={template.id} value={template.id}>
            {iconPrefix(template.icon)}
            {template.name}
          </option>
        ))}
      </select>
      {error && <span className="text-wiki-danger text-xs">{error}</span>}
    </label>
  );
}
