"use client";

import { useActionState, useEffect, useRef } from "react";
import { ConfirmButton } from "@/components/pages/confirm-button";
import { settingsInput } from "@/components/settings/parts";
import { es } from "@/i18n/es";
import { esUsage } from "@/i18n/usage";
import { formatBytes } from "@/lib/export/format";
import { FREE_SPACE_BYTES } from "@/lib/restore/limits";
import { type AppUsage, FREE_DB_BYTES, nearlyFull, type PersonUsage } from "@/lib/usage";
import {
  allowWorldCreator,
  removeWorldCreator,
  setCreatorLimits,
} from "@/server/actions/world-creators";
import type { FormState } from "@/server/actions/worlds";

const t = es.creators;
const u = esUsage.admin;
const initialState: FormState = { error: null };
const day = new Intl.DateTimeFormat("es", { dateStyle: "long", timeZone: "UTC" });

/** Panel del administrador: a quién le deja crear mundos y cuánto usa cada uno. Plegado: se usa muy de vez en cuando. */
export function WorldCreators({ usage }: { usage: AppUsage }) {
  const [state, formAction, pending] = useActionState(allowWorldCreator, initialState);
  const formRef = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state.done) formRef.current?.reset();
  }, [state]);
  const { people, filesBytes, dbBytes } = usage;
  const tight = nearlyFull(filesBytes, FREE_SPACE_BYTES) || nearlyFull(dbBytes, FREE_DB_BYTES);

  return (
    <details className="wiki-glass w-full max-w-[34rem] p-3">
      <summary className="flex min-h-11 cursor-pointer items-center text-sm font-bold md:min-h-8">
        {t.title}
      </summary>
      <div className="flex flex-col gap-3 pt-2">
        <p className="text-wiki-muted text-xs">{t.intro}</p>
        <div className="text-xs">
          <p>
            {u.total(
              formatBytes(filesBytes),
              formatBytes(FREE_SPACE_BYTES),
              formatBytes(dbBytes),
              formatBytes(FREE_DB_BYTES),
            )}
          </p>
          {tight && <p className="text-wiki-danger">{u.totalWarn}</p>}
          <p className="text-wiki-muted">{u.download}</p>
        </div>
        {!people.some((person) => person.role === "guest") && <p className="text-sm">{t.empty}</p>}
        <ul className="divide-wiki-line divide-y">
          {people.map((person) => (
            <Person key={person.id ?? person.email} person={person} />
          ))}
        </ul>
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

function Person({ person }: { person: PersonUsage }) {
  const { email, role, maxBytes, maxWorlds, lastSeen } = person;
  const note =
    role === "removed" ? u.removed : role === "admin" && !person.me ? u.otherAdmin : null;
  return (
    <li className="flex flex-col gap-1 py-2">
      <div className="flex items-center gap-3">
        <span className="min-w-0 flex-1 truncate text-sm">{person.me ? u.me : email}</span>
        {role === "guest" && person.id && (
          <form action={removeWorldCreator}>
            <input type="hidden" name="id" value={person.id} />
            <ConfirmButton
              message={t.confirmRemove(email)}
              className="text-wiki-danger min-h-11 px-2 text-xs hover:underline md:min-h-6"
            >
              <span aria-hidden>{t.remove}</span>
              <span className="sr-only">{t.removeNamed(email)}</span>
            </ConfirmButton>
          </form>
        )}
      </div>
      <p className="text-wiki-muted text-xs">
        {[
          note,
          esUsage.mine.worlds(person.worlds, maxWorlds),
          esUsage.mine.files(
            formatBytes(person.bytes),
            maxBytes === null ? null : formatBytes(maxBytes),
          ),
        ]
          .filter(Boolean)
          .join(" · ")}
      </p>
      {role === "guest" && (
        <>
          <p className={person.absent ? "text-wiki-danger text-xs" : "text-wiki-muted text-xs"}>
            {lastSeen
              ? (person.absent ? u.absent : u.lastSeen)(day.format(new Date(lastSeen)))
              : u.never}
          </p>
          {person.id && <Limits person={person} id={person.id} />}
        </>
      )}
    </li>
  );
}

function Limits({ person, id }: { person: PersonUsage; id: string }) {
  const [state, formAction, pending] = useActionState(setCreatorLimits, initialState);
  return (
    <details>
      <summary className="text-wiki-link flex min-h-11 cursor-pointer items-center text-xs md:min-h-6">
        <span aria-hidden>{u.change}</span>
        <span className="sr-only">{u.changeOf(person.email)}</span>
      </summary>
      <form action={formAction} className="flex flex-col gap-1 pt-1">
        <input type="hidden" name="id" value={id} />
        <div className="flex flex-wrap items-end gap-2 text-xs">
          <label className="flex flex-col gap-0.5">
            {u.maxWorlds}
            <input
              type="number"
              name="maxWorlds"
              required
              min={0}
              max={100}
              defaultValue={person.maxWorlds ?? 0}
              className={`${settingsInput} w-20`}
            />
          </label>
          <label className="flex flex-col gap-0.5">
            {u.maxMb}
            <input
              type="number"
              name="maxMb"
              required
              min={0}
              max={1024}
              defaultValue={Math.round((person.maxBytes ?? 0) / 1024 ** 2)}
              className={`${settingsInput} w-24`}
            />
          </label>
          <button type="submit" disabled={pending} className="btn btn-sm">
            {u.save}
          </button>
        </div>
        <p className="text-wiki-muted text-xs">{u.hint}</p>
        <p aria-live="polite" className={state.error ? "text-wiki-danger text-xs" : "text-xs"}>
          {state.error ?? (state.done ? u.saved : null)}
        </p>
      </form>
    </details>
  );
}
