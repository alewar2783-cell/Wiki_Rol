"use client";

import { type ReactNode, useState, useTransition } from "react";
import { es } from "@/i18n/es";
import type { FillPreview } from "@/lib/templates/fill";
import { previewTemplateFill } from "@/server/actions/templates";
import type { FormState } from "@/server/actions/worlds";
import { FillDialog } from "./fill-dialog";
import { settleAutosave } from "./settle";

type Target = { worldSlug: string; pageId: string; templateId: string };
type Asking = Target & { name: string; pages: FillPreview[] };

/**
 * Guardar una página (o un borrador) sobre una plantilla. Si a alguna página que ya salió de ella le va a faltar un dato,
 * primero pregunta dónde aplicarlo; si no hay nada que agregar, guarda directo.
 */
export function useSaveOver(
  save: (input: Target & { fillPageIds: string[] }) => Promise<FormState>,
  onSaved?: (filled: number) => void,
): {
  pending: boolean;
  error: string | null;
  start: (target: Target, name: string) => void;
  dialog: ReactNode;
} {
  const [asking, setAsking] = useState<Asking | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, run] = useTransition();

  const finish = async ({ worldSlug, pageId, templateId }: Target, fillPageIds: string[]) => {
    // Guardar un borrador lleva a otra pantalla: ahí no hay respuesta
    const result = await save({ worldSlug, pageId, templateId, fillPageIds });
    if (result?.error) return setError(result.error);
    setAsking(null);
    onSaved?.(fillPageIds.length);
  };
  const start = (target: Target, name: string) =>
    run(async () => {
      setError(null);
      if (!(await settleAutosave())) return setError(es.pageTemplates.errors.unsaved);
      const preview = await previewTemplateFill(target);
      if (preview.error) return setError(preview.error);
      if (preview.pages.some((page) => page.missing.length > 0)) {
        return setAsking({ ...target, name, pages: preview.pages });
      }
      await finish(target, []);
    });

  return {
    pending,
    error: asking ? null : error,
    start,
    dialog: asking && (
      <FillDialog
        templateName={asking.name}
        pages={asking.pages}
        pending={pending}
        error={error}
        onSave={(pageIds) =>
          run(async () => {
            setError(null);
            await finish(asking, pageIds);
          })
        }
        onClose={() => {
          setError(null);
          setAsking(null);
        }}
      />
    ),
  };
}
