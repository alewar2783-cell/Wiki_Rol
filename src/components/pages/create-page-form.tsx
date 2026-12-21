"use client";

import { XIcon } from "@/components/icons/x";
import { PlusIcon } from "@/components/icons/plus";
import { useActionState, useState } from "react";
import { es } from "@/i18n/es";
import { createPage } from "@/server/actions/pages";
import type { FormState } from "@/server/actions/worlds";

type Props = {
  worldId: string;
  worldSlug: string;
  parentId?: string;
  /** Texto del botón que abre el formulario. */
  label: string;
  /** Plantillas del mundo (TPL-03): "Nueva página desde plantilla". */
  templates?: { id: string; name: string; icon: string | null }[];
  /** Abierto desde otro botón (la lista): con qué tipo empieza y qué hacer al cancelar. */
  startAs?: "page" | "folder";
  /** Plantilla preseleccionada por id o por nombre (si existe en el mundo). */
  initialTemplateId?: string;
  initialTemplateName?: string;
  onClose?: () => void;
};

const initialState: FormState = { error: null };

function resolveInitialTemplateId(
  templates: { id: string; name: string }[],
  initialTemplateId?: string,
  initialTemplateName?: string,
): string {
  if (initialTemplateId && templates.some((t) => t.id === initialTemplateId)) {
    return initialTemplateId;
  }
  if (initialTemplateName) {
    const target = initialTemplateName.trim().toLocaleLowerCase("es");
    const match = templates.find((t) => t.name.trim().toLocaleLowerCase("es") === target);
    if (match) return match.id;
  }
  return "";
}

// Formulario plegable para que el GM cree una página o carpeta (nace oculta), en blanco o
// desde una plantilla.
export function CreatePageForm({
  worldId,
  worldSlug,
  parentId,
  label,
  templates = [],
  startAs,
  initialTemplateId,
  initialTemplateName,
  onClose,
}: Props) {
  const [open, setOpen] = useState(startAs !== undefined);
  const [templateId, setTemplateId] = useState(() =>
    resolveInitialTemplateId(templates, initialTemplateId, initialTemplateName),
  );
  const [state, formAction, pending] = useActionState(createPage, initialState);

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="text-wiki-link flex items-center gap-1 px-2 py-1 text-xs hover:underline"
      >
        <PlusIcon size={12} /> {label}
      </button>
    );
  }

  return (
    <form action={formAction} className="flex flex-col gap-2 px-2 py-1 text-sm">
      <input type="hidden" name="worldId" value={worldId} />
      <input type="hidden" name="worldSlug" value={worldSlug} />
      {parentId && <input type="hidden" name="parentId" value={parentId} />}
      <input
        name="title"
        required
        autoFocus
        maxLength={200}
        aria-label={es.pages.titleLabel}
        placeholder={es.pages.titlePlaceholder}
        className="border-wiki-border bg-wiki-bg rounded-wiki placeholder:text-wiki-muted border px-2 py-1"
      />
      {templates.length > 0 && (
        <label className="flex flex-col gap-1 text-xs">
          <span className="text-wiki-muted">{es.templates.fromTemplate}</span>
          <select
            name="templateId"
            value={templateId}
            onChange={(event) => setTemplateId(event.target.value)}
            className="border-wiki-border bg-wiki-bg rounded-wiki border px-2 py-1 text-sm"
          >
            <option value="">{es.templates.blank}</option>
            {templates.map((template) => (
              <option key={template.id} value={template.id}>
                {template.icon ? `${template.icon} ` : ""}
                {template.name}
              </option>
            ))}
          </select>
        </label>
      )}
      {!templateId && (
        <div className="flex items-center gap-3 text-xs">
          <label className="flex items-center gap-1">
            <input type="radio" name="kind" value="page" defaultChecked={startAs !== "folder"} />{" "}
            {es.pages.kindPage}
          </label>
          <label className="flex items-center gap-1">
            <input type="radio" name="kind" value="folder" defaultChecked={startAs === "folder"} />{" "}
            {es.pages.kindFolder}
          </label>
        </div>
      )}
      {state.error && <p className="text-wiki-danger text-xs">{state.error}</p>}
      <div className="flex gap-2">
        <button
          type="submit"
          disabled={pending}
          className="bg-wiki-accent text-wiki-bg rounded-wiki px-3 py-1 text-xs font-bold disabled:opacity-60"
        >
          {pending ? es.pages.creating : es.pages.create}
        </button>
        <button
          type="button"
          onClick={() => {
            setOpen(false);
            onClose?.();
          }}
          aria-label={es.savePoints.cancel}
          className="text-wiki-muted hover:text-wiki-text rounded-wiki p-1"
        >
          <XIcon size={14} />
        </button>
      </div>
    </form>
  );
}
