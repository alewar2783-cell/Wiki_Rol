"use client";

import { type FormEvent, useState, useTransition } from "react";
import { ArrowSquareOutIcon } from "@/components/icons/arrow-square-out";
import { esAssistant } from "@/i18n/assistant";
import {
  KEY_PAGES,
  PROVIDER_IDS,
  ProviderError,
  type ProviderId,
  providers,
} from "@/lib/assistant/providers";
import type { Setup, WikiLink } from "@/lib/assistant/storage";
import { connectAssistant } from "@/server/actions/assistant";

const control =
  "border-wiki-border bg-wiki-bg rounded-wiki h-10 w-full min-w-0 border px-3 max-md:h-11 max-md:text-base";
const label = "flex flex-col gap-1.5 text-[13px] font-semibold";

/** Paso 1: elegir la IA y pegar la clave. Se prueba antes de seguir. */
export function KeyStep({ onReady }: { onReady: (setup: Setup) => void }) {
  const t = esAssistant.setup;
  const [provider, setProvider] = useState<ProviderId>("gemini");
  const [key, setKey] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [checking, startChecking] = useTransition();

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const clean = key.trim();
    if (!clean) return;
    setError(null);
    startChecking(async () => {
      try {
        const models = await providers[provider].models(clean);
        if (models[0]) onReady({ provider, key: clean, model: models[0], models });
        else setError(t.noModels);
      } catch (problem) {
        // Una clave con caracteres raros no se puede ni mandar: para la persona es lo mismo que una clave mala
        const reason = problem instanceof ProviderError ? problem.reason : "bad_key";
        setError(esAssistant.problems[reason]);
      }
    });
  };

  return (
    <form onSubmit={submit} className="flex flex-col gap-3">
      <h2 className="font-bold">{t.title}</h2>
      <label className={label}>
        {t.provider}
        <select
          value={provider}
          onChange={(event) => {
            setProvider(event.target.value as ProviderId);
            setError(null);
          }}
          className={`${control} font-normal`}
        >
          {PROVIDER_IDS.map((id) => (
            <option key={id} value={id}>
              {t.names[id]}
            </option>
          ))}
        </select>
      </label>
      <div className="flex flex-col gap-1.5">
        <a
          href={KEY_PAGES[provider]}
          target="_blank"
          rel="noreferrer"
          className="btn w-full max-md:h-11"
        >
          {t.getKey[provider]} <ArrowSquareOutIcon size={14} />
        </a>
        <p className="text-wiki-muted text-[13px]">{t.steps[provider]}</p>
      </div>
      <label className={label}>
        {t.key}
        <input
          type="password"
          value={key}
          onChange={(event) => setKey(event.target.value)}
          placeholder={t.keyPlaceholder}
          autoComplete="off"
          spellCheck={false}
          required
          className={`${control} font-normal`}
        />
      </label>
      <p className="text-wiki-muted text-[13px]">
        {t.keyNote} {t.privacy[provider]}
      </p>
      <p role="alert" className="text-wiki-danger text-sm empty:hidden">
        {error}
      </p>
      <button type="submit" disabled={checking} className="btn btn-primary w-full max-md:h-11">
        {checking ? t.checking : t.check}
      </button>
    </form>
  );
}

/** Paso 2: el permiso para leer este mundo. */
export function AllowStep({
  worldSlug,
  worldName,
  isGm,
  onReady,
  onChangeKey,
}: {
  worldSlug: string;
  worldName: string;
  isGm: boolean;
  onReady: (link: WikiLink) => void;
  onChangeKey: () => void;
}) {
  const t = esAssistant.connect;
  const [propose, setPropose] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [connecting, startConnecting] = useTransition();
  const allow = () => {
    setError(null);
    startConnecting(async () => {
      const outcome = await connectAssistant({ worldSlug, propose }).catch(() => null);
      if (outcome?.ok) onReady(outcome.link);
      else setError(outcome?.error ?? t.failed);
    });
  };

  return (
    <div className="flex flex-col gap-3">
      <h2 className="font-bold">{t.title(worldName)}</h2>
      <ul className="flex list-disc flex-col gap-1 pl-5 text-sm">
        <li>{t.reads}</li>
        {isGm && <li className="font-bold">{t.readsGm}</li>}
        <li>{t.never}</li>
      </ul>
      <label className="flex min-h-11 items-start gap-2 text-sm">
        <input
          type="checkbox"
          checked={propose}
          onChange={(event) => setPropose(event.target.checked)}
          className="mt-1"
        />
        <span>
          {t.propose}
          <span className="text-wiki-muted block text-[13px]">
            {isGm ? t.proposeHintGm : t.proposeHint}
          </span>
        </span>
      </label>
      <p role="alert" className="text-wiki-danger text-sm empty:hidden">
        {error}
      </p>
      <button
        type="button"
        onClick={allow}
        disabled={connecting}
        className="btn btn-primary w-full max-md:h-11"
      >
        {connecting ? t.allowing : t.allow}
      </button>
      <button
        type="button"
        onClick={onChangeKey}
        className="text-wiki-muted hover:text-wiki-text min-h-9 text-sm hover:underline max-md:min-h-11"
      >
        {t.changeKey}
      </button>
    </div>
  );
}
