"use client";

import { useActionState } from "react";
import { ConfirmButton } from "@/components/pages/confirm-button";
import { esUsage } from "@/i18n/usage";
import { formatBytes } from "@/lib/export/format";
import type { Leftovers } from "@/lib/usage";
import { cleanLeftovers } from "@/server/actions/trash";
import type { FormState } from "@/server/actions/worlds";

const t = esUsage.leftovers;
const initialState: FormState = { error: null };

/** Los archivos que quedaron de mundos borrados (A8b): cuántos son, cuánto ocupan y borrarlos. Solo sale si hay. */
export function LeftoverFiles({ leftovers }: { leftovers: Leftovers }) {
  const [state, formAction, pending] = useActionState(cleanLeftovers, initialState);
  const size = formatBytes(leftovers.bytes);
  return (
    <section
      aria-label={t.title}
      className="wiki-glass flex w-full max-w-[34rem] flex-wrap items-center gap-3 p-3 text-sm"
    >
      <p className="min-w-0 flex-1 basis-52">{t.line(leftovers.files, size)}</p>
      <form action={formAction}>
        <ConfirmButton message={t.confirm(leftovers.files, size)} className="btn btn-sm">
          {pending ? t.cleaning : t.clean}
        </ConfirmButton>
      </form>
      <p aria-live="polite" className="text-wiki-danger basis-full text-xs empty:hidden">
        {state.error}
      </p>
    </section>
  );
}
