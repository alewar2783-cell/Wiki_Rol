"use client";

import { TrashIcon } from "@/components/icons/trash";
import { useRouter } from "@/components/panels/panel-context";
import { useState } from "react";
import { esDungeons } from "@/i18n/dungeons";
import { MAX_DUNGEON_DESCRIPTION, MAX_DUNGEON_NAME } from "@/lib/dungeons/limits";
import { deleteDungeon, updateDungeon } from "@/server/actions/dungeons";
import { ErrorLine } from "../maps/editor-parts";
import { PageSearch } from "../maps/page-search";
import { useDungeonRun } from "./use-dungeon-run";

const t = esDungeons.dungeonSettings;

export type DungeonInfo = {
  id: string;
  name: string;
  description: string;
  page: { id: string; title: string } | null;
};

const control = "border-wiki-border bg-wiki-bg rounded-wiki border px-2 py-1 text-sm";
const label = "text-wiki-muted text-xs tracking-wide uppercase";

// Ajustes de la mazmorra: nombre, descripción, página asociada y borrado (escribiendo el nombre).
export function DungeonSettings({
  worldSlug,
  dungeon,
}: {
  worldSlug: string;
  dungeon: DungeonInfo;
}) {
  const router = useRouter();
  const { run, error, pending } = useDungeonRun();
  const [resets, setResets] = useState(0);
  const [typed, setTyped] = useState("");
  const [deleting, setDeleting] = useState(false);

  const save = async (change: { name?: string; description?: string; page_id?: string | null }) => {
    const next = {
      name: dungeon.name,
      description: dungeon.description,
      ...change,
    };
    if (
      next.name === dungeon.name &&
      next.description === dungeon.description &&
      change.page_id === undefined
    ) {
      return;
    }
    const result = await run(() => updateDungeon({ worldSlug, dungeonId: dungeon.id, ...next }));
    if (!result.ok) setResets((count) => count + 1);
  };

  const remove = async () => {
    setDeleting(true);
    const result = await run(() =>
      deleteDungeon({ worldSlug, dungeonId: dungeon.id, confirmName: typed }),
    );
    if (result.ok) router.push(`/w/${worldSlug}/mazmorras`);
    else setDeleting(false);
  };

  return (
    <section aria-label={t.title} className="flex flex-col gap-4 text-sm">
      <div key={`${dungeon.name}:${dungeon.description}:${resets}`} className="flex flex-col gap-3">
        <label className="flex flex-col gap-1">
          <span className={label}>{t.name}</span>
          <input
            data-dungeon-field="name"
            defaultValue={dungeon.name}
            maxLength={MAX_DUNGEON_NAME}
            onBlur={(event) => void save({ name: event.target.value.trim() })}
            onKeyDown={(event) => {
              if (event.key === "Enter") event.currentTarget.blur();
            }}
            className={control}
          />
        </label>
        <label className="flex flex-col gap-1">
          <span className={label}>{t.description}</span>
          <textarea
            data-dungeon-field="description"
            defaultValue={dungeon.description}
            maxLength={MAX_DUNGEON_DESCRIPTION}
            rows={3}
            onBlur={(event) => void save({ description: event.target.value.trim() })}
            className={control}
          />
        </label>
      </div>

      <div className="flex flex-col gap-1">
        <p className={label}>{t.page}</p>
        <p className="text-xs" aria-live="polite">
          {dungeon.page ? esDungeons.pageLink(dungeon.page.title) : t.noPage}
        </p>
        <PageSearch
          worldSlug={worldSlug}
          disabled={pending}
          onPick={(page) => void save({ page_id: page.id })}
        />
        {dungeon.page && (
          <button
            type="button"
            disabled={pending}
            onClick={() => void save({ page_id: null })}
            className="text-wiki-link self-start text-xs hover:underline disabled:opacity-60"
          >
            {t.clearPage}
          </button>
        )}
      </div>
      <ErrorLine message={error} />

      <div className="border-wiki-border flex flex-col gap-2 border-t pt-3">
        <p className="text-wiki-muted text-xs">{t.deleteHint(dungeon.name)}</p>
        <input
          aria-label={t.deleteLabel}
          data-dungeon-field="confirm"
          value={typed}
          onChange={(event) => setTyped(event.target.value)}
          className={control}
        />
        <button
          type="button"
          data-dungeon-action="delete"
          disabled={deleting || typed.trim() !== dungeon.name}
          onClick={() => void remove()}
          className="border-wiki-danger text-wiki-danger rounded-wiki inline-flex items-center gap-1 self-start border px-3 py-1 disabled:opacity-40"
        >
          <TrashIcon size={14} aria-hidden /> {deleting ? t.deleting : t.delete}
        </button>
      </div>
    </section>
  );
}
