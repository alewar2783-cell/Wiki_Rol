"use client";

import { useRouter } from "@/components/panels/panel-context";
import { type FormEvent, useState, useTransition } from "react";
import { es } from "@/i18n/es";
import { MINI_NAME_MAX } from "@/lib/sheets/minis";
import { createMini } from "@/server/actions/minis";

const field = "border-wiki-border bg-wiki-bg rounded-wiki border px-2 py-1 text-sm";

/** Crea una mini-ficha de este personaje. El GM elige el molde; un jugador usa el de siempre (no los puede leer). */
export function NewMiniForm({
  worldSlug,
  playthroughId,
  ownerParticipationId,
  templates,
}: {
  worldSlug: string;
  playthroughId: string;
  ownerParticipationId: string;
  templates: { id: string; name: string }[];
}) {
  const router = useRouter();
  const [name, setName] = useState("");
  const [templateId, setTemplateId] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!name.trim()) return;
    setError(null);
    startTransition(async () => {
      const outcome = await createMini({
        worldSlug,
        playthroughId,
        name,
        ownerParticipationId,
        ...(templateId ? { templateId } : {}),
      });
      if (outcome.ok) {
        setName("");
        router.refresh();
      } else setError(outcome.error);
    });
  };

  return (
    <form
      onSubmit={submit}
      className="flex flex-wrap items-end gap-2"
      aria-label={es.minis.tab.newTitle}
    >
      <label className="flex flex-col gap-0.5 text-sm">
        <span className="text-wiki-muted">{es.minis.tab.name}</span>
        <input
          type="text"
          value={name}
          maxLength={MINI_NAME_MAX}
          onChange={(event) => setName(event.target.value)}
          className={`${field} w-48`}
        />
      </label>
      {templates.length > 0 && (
        <label className="flex flex-col gap-0.5 text-sm">
          <span className="text-wiki-muted">{es.minis.tab.template}</span>
          <select
            value={templateId}
            onChange={(event) => setTemplateId(event.target.value)}
            className={field}
          >
            <option value="">—</option>
            {templates.map((template) => (
              <option key={template.id} value={template.id}>
                {template.name}
              </option>
            ))}
          </select>
        </label>
      )}
      <button
        type="submit"
        disabled={pending || !name.trim()}
        className="bg-wiki-accent text-wiki-bg rounded-wiki px-3 py-1 text-sm font-semibold disabled:opacity-50"
      >
        {es.minis.tab.create}
      </button>
      {error && (
        <p role="alert" className="text-wiki-danger w-full text-sm">
          {error}
        </p>
      )}
    </form>
  );
}
