"use client";

import { useActionState, useState } from "react";
import { esAgents } from "@/i18n/agents";
import { AGENT_DAYS, DEFAULT_AGENT_DAYS } from "@/lib/agents/oauth";
import { approveAgent, denyAgent } from "@/server/actions/agents";
import type { FormState } from "@/server/actions/worlds";
import type { AgentWorld } from "@/server/queries/agents";

const t = esAgents.consent;
const initialState: FormState = { error: null };
const field = "border-wiki-border bg-wiki-bg rounded-wiki border px-3 py-2";

/** El permiso: qué mundo, qué puede hacer y por cuánto tiempo. */
export function ConsentForm({
  authorizationId,
  worlds,
  gmReadsSecrets,
  defaultName,
}: {
  authorizationId: string;
  worlds: AgentWorld[];
  /** El interruptor de la base: ¿la IA del GM lee los secretos? */
  gmReadsSecrets: boolean;
  defaultName: string;
}) {
  const [state, formAction, pending] = useActionState(approveAgent, initialState);
  const [worldId, setWorldId] = useState(worlds[0]?.id ?? "");
  const isGm = worlds.find((world) => world.id === worldId)?.isGm ?? false;

  return (
    <form action={formAction} className="flex flex-col gap-4 text-left">
      <input type="hidden" name="authorizationId" value={authorizationId} />

      <label className="flex flex-col gap-1 font-bold">
        {t.world}
        <select
          name="worldId"
          value={worldId}
          onChange={(event) => setWorldId(event.target.value)}
          className={`${field} min-h-11 font-normal`}
        >
          {worlds.map((world) => (
            <option key={world.id} value={world.id}>
              {world.name}
              {world.isGm && t.gmSuffix}
            </option>
          ))}
        </select>
      </label>

      <fieldset className="flex flex-col">
        <legend className="font-bold">{t.permission}</legend>
        <label className="flex min-h-11 items-center gap-2">
          <input type="radio" name="permission" value="read" defaultChecked />
          {t.read}
        </label>
        <label className="flex min-h-11 items-center gap-2">
          <input type="radio" name="permission" value="propose" />
          <span>
            {t.propose}
            <span className="text-wiki-muted block text-sm">{t.proposeHint}</span>
          </span>
        </label>
      </fieldset>

      <label className="flex flex-col gap-1 font-bold">
        {t.days}
        <select
          name="days"
          defaultValue={DEFAULT_AGENT_DAYS}
          className={`${field} min-h-11 font-normal`}
        >
          {AGENT_DAYS.map((days) => (
            <option key={days} value={days}>
              {t.dayOption(days)}
            </option>
          ))}
        </select>
      </label>

      <label className="flex flex-col gap-1 font-bold">
        {t.name}
        <input
          name="name"
          required
          maxLength={60}
          defaultValue={defaultName}
          className={`${field} min-h-11 font-normal`}
        />
      </label>

      <ul className="text-wiki-muted flex list-disc flex-col gap-1 pl-5 text-sm">
        {isGm && (
          <li className="text-wiki-text font-bold">
            {gmReadsSecrets ? t.gmWarning : t.gmNoSecrets}
          </li>
        )}
        <li>{t.company}</li>
        <li>{t.account}</li>
        <li>{t.journals}</li>
        <li>{t.never}</li>
      </ul>

      <p aria-live="polite" className="text-wiki-danger min-h-5 text-sm">
        {state.error}
      </p>

      <div className="flex flex-col gap-2">
        <button
          type="submit"
          disabled={pending}
          className="bg-wiki-accent text-wiki-bg rounded-wiki px-4 py-3 font-bold hover:brightness-110 disabled:opacity-60"
        >
          {pending ? t.allowing : t.allow}
        </button>
        <button
          type="submit"
          formAction={denyAgent}
          formNoValidate
          disabled={pending}
          className="text-wiki-muted hover:text-wiki-text min-h-11 underline-offset-4 hover:underline"
        >
          {t.deny}
        </button>
      </div>
    </form>
  );
}
