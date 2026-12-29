"use client";

import Link from "next/link";
import { type FormEvent, type KeyboardEvent, useEffect, useRef, useState } from "react";
import { ArrowUpIcon } from "@/components/icons/arrow-up";
import { NotePencilIcon } from "@/components/icons/note-pencil";
import { StopFillIcon } from "@/components/icons/stop-fill";
import { useWorkspace } from "@/components/panels/workspace";
import { IconButton } from "@/components/shell/ui";
import { esAssistant as t } from "@/i18n/assistant";
import { parsePanelHref } from "@/lib/panels/routes";
import { useAssistantStore } from "@/stores/assistant";
import { AnswerText } from "./answer-text";
import { AllowStep, KeyStep } from "./assistant-setup";

const link = "text-wiki-link text-sm hover:underline";
const scroll =
  "flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto overscroll-contain p-3 text-[15px]";

/** «Mi IA»: el chat con la clave de cada uno, en el panel de la derecha. */
export function AssistantPanel() {
  const { worldSlug, worldName, isGm, userId, viewingAs } = useWorkspace();
  const store = useAssistantStore();
  const { load, setup, link: wikiLink, problem } = store;
  useEffect(() => load(userId, worldSlug), [load, userId, worldSlug]);
  if (store.user !== userId || store.world !== worldSlug) return null;

  if (viewingAs) return <p className={`${scroll} text-wiki-muted`}>{t.viewingAs}</p>;
  if (setup && wikiLink) return <Chat />;
  return (
    <div className={scroll}>
      {!setup && (
        <div className="flex flex-col gap-1">
          <p className="font-display text-lg leading-tight font-bold">{t.hello}</p>
          <p className="text-wiki-muted text-sm">{t.helloBody}</p>
        </div>
      )}
      {problem && (
        <p role="alert" className="text-wiki-warning text-sm">
          {t.problems[problem]}
        </p>
      )}
      {setup ? (
        <AllowStep
          key={worldSlug}
          worldSlug={worldSlug}
          worldName={worldName}
          isGm={isGm}
          onReady={(link) => store.saveLink(userId, worldSlug, link)}
          onChangeKey={() => store.saveSetup(null)}
        />
      ) : (
        <KeyStep onReady={store.saveSetup} />
      )}
      <Link href="/conectar-ia" className={link}>
        {t.claude}
      </Link>
    </div>
  );
}

/** Lo que la persona tiene abierto, para que «esta página» se entienda. */
function usePlace() {
  const { worldSlug, main, isHome, state, card } = useWorkspace();
  if (isHome) return null;
  const href = [main, ...state.side][state.active] ?? main;
  const found = card(href);
  if (!found) return null;
  const route = parsePanelHref(worldSlug, href);
  return { title: found.title, id: found.id ?? (route?.kind === "sheet" ? route.id : null) };
}

function Chat() {
  const { worldSlug, isGm } = useWorkspace();
  const { messages, busy, tool, problem, setup, send, retry, stop, newChat } = useAssistantStore();
  const place = usePlace();
  const [draft, setDraft] = useState("");
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => {
    end.current?.scrollIntoView({ block: "end" });
  }, [messages.length, busy, problem]);

  const ask = (text: string) => {
    setDraft("");
    void send(text, place);
  };
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!busy) ask(draft);
  };
  const onKey = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key !== "Enter" || event.shiftKey || event.nativeEvent.isComposing) return;
    event.preventDefault();
    if (!busy) ask(draft);
  };

  return (
    <>
      <div className={scroll} role="log" aria-label={t.chat.label} tabIndex={0}>
        {messages.length === 0 && (
          <div className="flex flex-col gap-2">
            <p className="font-display text-lg font-bold">{t.chat.empty}</p>
            {(isGm ? t.chat.examplesGm : t.chat.examples).map((example) => (
              <button
                key={example}
                type="button"
                onClick={() => ask(example)}
                className="border-wiki-border hover:bg-wiki-hover rounded-wiki min-h-10 border px-3 py-2 text-left text-sm max-md:min-h-11"
              >
                {example}
              </button>
            ))}
          </div>
        )}
        {messages.map((message, index) =>
          message.role === "user" ? (
            <p
              key={index}
              className="bg-wiki-selected rounded-wiki max-w-[90%] self-end px-3 py-2 break-words whitespace-pre-line"
            >
              <span className="sr-only">{t.chat.you}: </span>
              {message.text}
            </p>
          ) : (
            <div key={index} className="flex flex-col gap-2 break-words">
              <span className="sr-only">{t.chat.ai}:</span>
              <AnswerText text={message.text} worldSlug={worldSlug} />
              {message.proposed && (
                <Link href={`/w/${worldSlug}/propuestas`} className="btn btn-primary self-start">
                  {t.chat.proposed}
                </Link>
              )}
            </div>
          ),
        )}
        {busy && (
          <p role="status" className="text-wiki-muted text-sm">
            {tool ? (t.chat.tools[tool] ?? t.chat.reading) : t.chat.thinking}
          </p>
        )}
        {problem && (
          <div role="alert" className="flex flex-col items-start gap-2 text-sm">
            <p className="text-wiki-danger">{t.problems[problem]}</p>
            <button type="button" onClick={() => void retry(place)} className="btn btn-sm">
              {t.chat.retry}
            </button>
          </div>
        )}
        <div ref={end} />
      </div>
      <form
        onSubmit={submit}
        className="border-wiki-line flex shrink-0 flex-col gap-1.5 border-t p-2.5"
      >
        <div className="flex items-end gap-1.5">
          <textarea
            aria-label={t.chat.input}
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            onKeyDown={onKey}
            placeholder={t.chat.placeholder}
            rows={2}
            maxLength={4000}
            className="border-wiki-border bg-wiki-bg rounded-wiki min-w-0 flex-1 resize-none border px-3 py-2 text-[15px] max-md:text-base"
          />
          {busy ? (
            <button
              type="button"
              onClick={stop}
              aria-label={t.chat.stop}
              title={t.chat.stop}
              className="btn size-11 shrink-0 p-0!"
            >
              <StopFillIcon size={16} />
            </button>
          ) : (
            <button
              type="submit"
              disabled={!draft.trim()}
              aria-label={t.chat.send}
              title={t.chat.send}
              className="btn btn-primary size-11 shrink-0 p-0!"
            >
              <ArrowUpIcon size={18} />
            </button>
          )}
        </div>
        <div className="flex items-start gap-1">
          <details className="min-w-0 flex-1">
            <summary className="text-wiki-muted hover:text-wiki-text flex min-h-7 cursor-pointer items-center text-[12.5px] font-semibold max-md:min-h-11">
              {t.options.title}
            </summary>
            {setup && <Options />}
          </details>
          {messages.length > 0 && (
            <IconButton
              icon={NotePencilIcon}
              label={t.chat.newChat}
              small
              iconSize={16}
              onClick={newChat}
            />
          )}
        </div>
        <p className="text-wiki-muted text-[11.5px]">{t.chat.mistakes}</p>
      </form>
    </>
  );
}

function Options() {
  const { setup, busy, saveSetup, forget } = useAssistantStore();
  if (!setup) return null;
  const models = setup.models.includes(setup.model) ? setup.models : [setup.model, ...setup.models];
  const forgetAll = () => {
    if (!window.confirm(t.options.forgetConfirm)) return;
    void forget();
  };
  return (
    <div className="flex flex-col items-start gap-2 py-1">
      <label className="flex w-full flex-col gap-1 text-[12.5px] font-semibold">
        {t.options.model}
        <select
          value={setup.model}
          disabled={busy}
          onChange={(event) => saveSetup({ ...setup, model: event.target.value })}
          className="border-wiki-border bg-wiki-bg rounded-wiki h-9 w-full min-w-0 border px-2 font-normal max-md:h-11"
        >
          {models.map((model) => (
            <option key={model}>{model}</option>
          ))}
        </select>
      </label>
      <Link href="/conectar-ia" className={link}>
        {t.options.more}
      </Link>
      <button
        type="button"
        onClick={forgetAll}
        disabled={busy}
        className="text-wiki-danger min-h-7 text-sm hover:underline max-md:min-h-11"
      >
        {t.options.forget}
      </button>
    </div>
  );
}
