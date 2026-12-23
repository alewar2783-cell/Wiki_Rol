"use client";

import Link from "next/link";
import { useRouter } from "@/components/panels/panel-context";
import { type FormEvent, useState, useTransition } from "react";
import { InvokeButton } from "@/components/character-sheet/minis/invoke-mini";
import { es } from "@/i18n/es";
import { MINI_NAME_MAX, type WorldMini } from "@/lib/sheets/minis";
import { sheetPath } from "@/lib/sheet-path";
import { createWorldMini, deleteWorldMini, setWorldMiniPublic } from "@/server/actions/minis";

// La pestaña «Mini-fichas» del catálogo. El GM ve todos los modelos, decide cuáles ven los jugadores y los abre con la
// pantalla completa de ficha; un jugador ve los públicos y los invoca para su personaje activo.

const field = "border-wiki-border bg-wiki-bg rounded-wiki border px-2 py-1 text-sm";

export function CatalogMinis({
  worldSlug,
  models,
  templates,
  isGm,
  invokeTarget,
}: {
  worldSlug: string;
  models: WorldMini[];
  templates: { id: string; name: string; preset: string | null }[];
  isGm: boolean;
  /** Dónde cae lo que se invoca: la partida y el dueño (nulo: suelta). Nulo si no hay a dónde. */
  invokeTarget: { playthroughId: string; ownerParticipationId: string | null } | null;
}) {
  const t = es.minis.catalog;
  const router = useRouter();
  const [name, setName] = useState("");
  const [templateId, setTemplateId] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const chosen = templateId || templates[0]?.id || "";

  const run = (
    task: () => Promise<{ ok: true } | { ok: false; error: string }>,
    then?: () => void,
  ) => {
    setError(null);
    startTransition(async () => {
      const outcome = await task();
      if (!outcome.ok) {
        setError(outcome.error);
        return;
      }
      then?.();
      router.refresh();
    });
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!name.trim() || !chosen) return;
    run(
      () => createWorldMini({ worldSlug, name, templateId: chosen }),
      () => setName(""),
    );
  };

  return (
    <div className="flex flex-col gap-4">
      <p className="text-wiki-muted text-sm">{t.intro}</p>
      {isGm && (
        <form onSubmit={submit} aria-label={t.newTitle} className="flex flex-wrap items-end gap-2">
          <label className="flex flex-col gap-0.5 text-sm">
            <span className="text-wiki-muted">{t.name}</span>
            <input
              type="text"
              value={name}
              maxLength={MINI_NAME_MAX}
              onChange={(event) => setName(event.target.value)}
              className={`${field} w-48`}
            />
          </label>
          <label className="flex flex-col gap-0.5 text-sm">
            <span className="text-wiki-muted">{t.template}</span>
            <select
              value={chosen}
              onChange={(event) => setTemplateId(event.target.value)}
              className={field}
            >
              {templates.map((template) => (
                <option key={template.id} value={template.id}>
                  {template.name}
                </option>
              ))}
            </select>
          </label>
          <button
            type="submit"
            disabled={pending || !name.trim() || !chosen}
            className="bg-wiki-accent text-wiki-bg rounded-wiki px-3 py-1 text-sm font-semibold disabled:opacity-50"
          >
            {t.create}
          </button>
        </form>
      )}
      {error && (
        <p role="alert" className="text-wiki-danger text-sm">
          {error}
        </p>
      )}
      {models.length === 0 ? (
        <p className="text-wiki-muted text-sm">{t.empty}</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {models.map((model) => (
            <li
              key={model.id}
              data-testid="catalog-mini"
              className="border-wiki-border rounded-wiki flex flex-wrap items-center gap-x-3 gap-y-1 border p-2 text-sm"
            >
              {isGm ? (
                <Link
                  href={sheetPath(worldSlug, model.id)}
                  className="text-wiki-link font-semibold hover:underline"
                >
                  {model.name}
                </Link>
              ) : (
                <span className="font-semibold">{model.name}</span>
              )}
              {model.templateName && (
                <span className="text-wiki-muted text-xs">{model.templateName}</span>
              )}
              {model.primaryResourceLabel && (
                <span className="text-wiki-muted text-xs">{model.primaryResourceLabel}</span>
              )}
              {isGm && (
                <label className="flex items-center gap-1 text-xs">
                  <input
                    type="checkbox"
                    aria-label={t.visibleOf(model.name)}
                    disabled={pending}
                    checked={model.isPublic === true}
                    onChange={(event) => {
                      const isPublic = event.target.checked;
                      run(() => setWorldMiniPublic({ worldSlug, id: model.id, isPublic }));
                    }}
                  />
                  {t.visibleOf(model.name)}
                </label>
              )}
              {invokeTarget && (
                <InvokeButton
                  worldSlug={worldSlug}
                  playthroughId={invokeTarget.playthroughId}
                  ownerParticipationId={invokeTarget.ownerParticipationId}
                  model={model}
                  onError={setError}
                />
              )}
              {isGm && (
                <button
                  type="button"
                  disabled={pending}
                  aria-label={t.removeNamed(model.name)}
                  onClick={() => {
                    if (!window.confirm(t.removeConfirm(model.name))) return;
                    run(() => deleteWorldMini({ worldSlug, id: model.id }));
                  }}
                  className="text-wiki-danger ml-auto text-xs hover:underline disabled:opacity-50"
                >
                  {t.remove}
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
