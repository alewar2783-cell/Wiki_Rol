"use client";

import { useActionState, useState } from "react";
import { es } from "@/i18n/es";
import { esUsage } from "@/i18n/usage";
import { formatBytes } from "@/lib/export/format";
import { purgeWorld, recoverWorldToExport } from "@/server/actions/trash";
import type { FormState } from "@/server/actions/worlds";
import type { TrashedWorld } from "@/server/queries/trash";

const t = esUsage.purge;
const initialState: FormState = { error: null };

/** Borrar para siempre un mundo de la papelera: antes dice qué se va con él y ofrece bajar el ZIP (A8b). */
export function PurgeWorld({ world }: { world: TrashedWorld }) {
  const [asking, setAsking] = useState(false);
  const [state, formAction, pending] = useActionState(purgeWorld, initialState);

  if (!asking) {
    return (
      <button
        type="button"
        onClick={() => setAsking(true)}
        className="text-wiki-danger min-h-11 text-xs hover:underline md:min-h-6"
      >
        {es.pages.purge}
      </button>
    );
  }
  return (
    <div
      role="group"
      aria-label={t.title(world.name)}
      className="border-wiki-danger rounded-wiki flex basis-full flex-col gap-2 border border-dashed p-3 text-[12.5px]"
    >
      <p>
        {t.warn} {world.files > 0 && t.files(world.files, formatBytes(world.bytes))}
      </p>
      <p className="text-wiki-muted">{t.copy}</p>
      <div className="flex flex-wrap items-center gap-3">
        <form action={recoverWorldToExport}>
          <input type="hidden" name="id" value={world.id} />
          <button type="submit" disabled={pending} className="btn btn-sm">
            {t.recover}
          </button>
        </form>
        <form action={formAction}>
          <input type="hidden" name="id" value={world.id} />
          <button type="submit" disabled={pending} className="btn btn-sm btn-danger">
            {pending ? t.pending : t.confirm}
          </button>
        </form>
        <button
          type="button"
          disabled={pending}
          onClick={() => setAsking(false)}
          className="btn btn-sm btn-quiet"
        >
          {es.savePoints.cancel}
        </button>
      </div>
      <p aria-live="polite" className="text-wiki-danger text-xs empty:hidden">
        {state.error}
      </p>
    </div>
  );
}
