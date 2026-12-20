"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { LinkIcon } from "@/components/icons/link";
import { es } from "@/i18n/es";

const t = es.hub;

/** Del enlace pegado (o solo el código) saca el código de invitación. Null si no parece uno. */
export function inviteCodeFrom(text: string): string | null {
  const trimmed = text.trim();
  const match =
    /\/unirse\/([A-Za-z0-9_-]{4,64})/.exec(trimmed) ?? /^([A-Za-z0-9_-]{4,64})$/.exec(trimmed);
  return match?.[1] ?? null;
}

/** «Unirme con un enlace»: un botón que se abre en un campo para pegar el enlace que mandó el GM. */
export function JoinByLink() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState("");
  const [error, setError] = useState(false);

  if (!open) {
    return (
      <button type="button" className="btn" onClick={() => setOpen(true)}>
        <LinkIcon size={18} />
        {t.join}
      </button>
    );
  }
  return (
    <form
      className="flex w-full flex-col gap-1.5"
      onSubmit={(event) => {
        event.preventDefault();
        const code = inviteCodeFrom(value);
        if (!code) return setError(true);
        router.push(`/unirse/${code}`);
      }}
    >
      <label htmlFor="hub-join" className="text-wiki-soft text-[12.5px] font-semibold">
        {t.joinLabel}
      </label>
      <div className="flex gap-2">
        <input
          id="hub-join"
          autoFocus
          value={value}
          onChange={(event) => {
            setValue(event.target.value);
            setError(false);
          }}
          placeholder={t.joinPlaceholder}
          aria-invalid={error || undefined}
          className="border-wiki-glass-line focus:border-wiki-accent aria-invalid:border-wiki-danger h-9 min-w-0 flex-1 rounded-[var(--wiki-radius)] border bg-[color-mix(in_srgb,var(--wiki-bg)_45%,transparent)] px-3 text-sm"
        />
        <button type="submit" className="btn btn-primary">
          {t.joinGo}
        </button>
      </div>
      {error && <p className="text-wiki-danger text-[12.5px]">{t.joinInvalid}</p>}
    </form>
  );
}
