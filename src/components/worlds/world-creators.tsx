"use client";

import { useActionState, useEffect, useRef } from "react";
import { ConfirmButton } from "@/components/pages/confirm-button";
import { settingsInput } from "@/components/settings/parts";
import { es } from "@/i18n/es";
import { allowWorldCreator, removeWorldCreator } from "@/server/actions/world-creators";
import type { FormState } from "@/server/actions/worlds";
import type { WorldCreator } from "@/server/queries/world-creators";

const t = es.creators;
const initialState: FormState = { error: null };

/** Panel del administrador: a quién le deja crear mundos. Plegado, porque se usa muy de vez en cuando. */
export function WorldCreators({ creators }: { creators: WorldCreator[] }) {
  const [state, formAction, pending] = useActionState(allowWorldCreator, initialState);
  const formRef = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state.done) formRef.current?.reset();
  }, [state]);

  return (
    <details className="wiki-glass w-full max-w-[34rem] p-3">
      <summary className="flex min-h-11 cursor-pointer items-center text-sm font-bold md:min-h-8">
        {t.title}
      </summary>
      <div className="flex flex-col gap-3 pt-2">
        <p className="text-wiki-muted text-xs">{t.intro}</p>
        {creators.length === 0 ? (
          <p className="text-sm">{t.empty}</p>
        ) : (
          <ul className="divide-wiki-line divide-y">
            {creators.map((creator) => (
              <li key={creator.id} className="flex min-h-11 items-center gap-3">
                <span className="min-w-0 flex-1 truncate text-sm">{creator.email}</span>
                <form action={removeWorldCreator}>
                  <input type="hidden" name="id" value={creator.id} />
                  <ConfirmButton
                    message={t.confirmRemove(creator.email)}
                    className="text-wiki-danger min-h-11 px-2 text-xs hover:underline"
                  >
                    <span aria-hidden>{t.remove}</span>
                    <span className="sr-only">{t.removeNamed(creator.email)}</span>
                  </ConfirmButton>
                </form>
              </li>
            ))}
          </ul>
        )}
        <form ref={formRef} action={formAction} className="flex flex-col gap-1">
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="email"
              name="email"
              required
              maxLength={254}
              autoComplete="off"
              aria-label={t.emailLabel}
              placeholder={t.emailPlaceholder}
              className={`${settingsInput} min-w-[min(12rem,100%)] flex-1`}
            />
            <button type="submit" disabled={pending} className="btn btn-primary">
              {t.allow}
            </button>
          </div>
          <p aria-live="polite" className="text-wiki-danger text-xs">
            {state.error}
          </p>
        </form>
      </div>
    </details>
  );
}
