"use client";

import { CheckIcon } from "@/components/icons/check";
import { useRouter } from "@/components/panels/panel-context";
import { useMemo, useState, useTransition } from "react";
import { es } from "@/i18n/es";
import { resolveKnowledgeRequest } from "@/server/actions/requests";
import type { RequestReview } from "@/server/queries/requests";

const field = "border-wiki-border bg-wiki-bg rounded-wiki min-w-0 border px-2 py-1 text-sm";

type AudienceMode = "requester" | "playthrough" | "some";

/**
 * Qué revelar y a quién (F6.4, REQ-02/03, K-02). La página entera, en orden, con lo que ese
 * personaje ya ve en gris y casillas en lo que no. Para ver algo hay que ver lo que lo contiene:
 * al marcar un bloque se marcan sus contenedores ocultos (y la página, si no la ve).
 */
export function ReviewForm({ worldSlug, review }: { worldSlug: string; review: RequestReview }) {
  const router = useRouter();
  const { request, page, blocks, properties, images } = review;
  const who = request.participationLabel;
  const parents = useMemo(
    () => new Map(blocks.map((block) => [block.id, block.parentId])),
    [blocks],
  );
  const unknownBlocks = blocks.filter((block) => !block.known);
  const unknownProperties = properties.filter((p) => !p.known && p.revealable);
  const unknownImages = images.filter((image) => !image.known);
  const known = new Set(blocks.filter((block) => block.known).map((block) => block.id));

  const [chosen, setChosen] = useState<ReadonlySet<string>>(new Set());
  const [pageChosen, setPageChosen] = useState(false);
  const [mode, setMode] = useState<AudienceMode>("requester");
  const [some, setSome] = useState<ReadonlySet<string>>(new Set([request.participationId]));
  const [message, setMessage] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, startBusy] = useTransition();

  const nothingLeft =
    page.known &&
    unknownBlocks.length === 0 &&
    unknownProperties.length === 0 &&
    unknownImages.length === 0;
  const anyChosen = chosen.size > 0;

  /** Marcar un bloque marca sus contenedores ocultos; desmarcarlo desmarca lo de dentro. */
  const toggleBlock = (id: string, on: boolean) => {
    const next = new Set(chosen);
    if (on) {
      for (let current: string | null = id; current; current = parents.get(current) ?? null) {
        if (!known.has(current)) next.add(current);
      }
    } else {
      next.delete(id);
      for (const block of blocks) {
        for (let up = block.parentId; up; up = parents.get(up) ?? null) {
          if (up === id) next.delete(block.id);
        }
      }
    }
    setChosen(next);
  };
  const toggle = (id: string, on: boolean) => {
    const next = new Set(chosen);
    if (on) next.add(id);
    else next.delete(id);
    setChosen(next);
  };
  const everything = () =>
    new Set([...unknownBlocks, ...unknownProperties, ...unknownImages].map((item) => item.id));

  const audience = () =>
    mode === "requester"
      ? [request.participationId]
      : mode === "playthrough"
        ? [review.playthrough.id]
        : [...some];

  const submit = (approve: boolean, selection: ReadonlySet<string>) =>
    startBusy(async () => {
      setError(null);
      const outcome = await resolveKnowledgeRequest({
        worldSlug,
        requestId: request.id,
        approve,
        gmMessage: message,
        blockIds: blocks.filter((block) => selection.has(block.id)).map((block) => block.id),
        propertyIds: properties.filter((p) => selection.has(p.id)).map((p) => p.id),
        imageIds: images.filter((image) => selection.has(image.id)).map((image) => image.id),
        audience: audience(),
      });
      if (!outcome.ok) {
        setError(outcome.error);
        return;
      }
      router.refresh();
    });

  return (
    <form
      aria-label={es.requests.whatToReveal(who)}
      className="flex flex-col gap-4 text-sm"
      onSubmit={(event) => {
        event.preventDefault();
        submit(true, chosen);
      }}
    >
      <section className="border-wiki-border rounded-wiki flex flex-col gap-1 border p-3">
        <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-bold">{es.requests.whatToReveal(who)}</h2>
          {!nothingLeft && (
            <span className="flex gap-3 text-xs">
              <button type="button" className="underline" onClick={() => setChosen(everything())}>
                {es.requests.markAll}
              </button>
              <button
                type="button"
                className="underline"
                onClick={() => {
                  setChosen(new Set());
                  setPageChosen(false);
                }}
              >
                {es.requests.markNone}
              </button>
            </span>
          )}
        </div>
        {nothingLeft && <p className="text-wiki-muted">{es.requests.allKnown}</p>}
        {!page.known && (
          <label className="flex items-center gap-2 font-bold">
            <input
              type="checkbox"
              checked={pageChosen || anyChosen}
              disabled={anyChosen}
              onChange={(event) => setPageChosen(event.target.checked)}
            />
            {es.requests.wholePageItem(page.title)}
            {anyChosen && (
              <span className="text-wiki-muted text-xs font-normal">
                {es.requests.wholePageNeeded}
              </span>
            )}
          </label>
        )}
        <ul className="flex flex-col gap-0.5">
          {blocks.map((block) => {
            const label =
              block.text || es.requests.noText(es.blocks.types[block.type] ?? block.type);
            const asked = block.id === request.sourceBlockId || block.id === request.targetBlockId;
            return (
              <li
                key={block.id}
                style={{ paddingLeft: `${block.depth * 1.25}rem` }}
                className={asked ? "bg-wiki-panel rounded-wiki" : ""}
              >
                {block.known ? (
                  <span className="text-wiki-muted flex items-start gap-2">
                    <CheckIcon
                      size={14}
                      className="mt-0.5 shrink-0"
                      aria-label={es.requests.knownMark}
                    />
                    <span className="line-clamp-2">{label}</span>
                  </span>
                ) : (
                  <label className="flex items-start gap-2">
                    <input
                      type="checkbox"
                      className="mt-1"
                      checked={chosen.has(block.id)}
                      onChange={(event) => toggleBlock(block.id, event.target.checked)}
                    />
                    <span className="line-clamp-2">{label}</span>
                  </label>
                )}
                {asked && (
                  <span className="text-wiki-accent ml-6 text-xs">← {es.requests.askedMark}</span>
                )}
              </li>
            );
          })}
        </ul>
        {properties.length > 0 && (
          <>
            <h3 className="text-wiki-muted mt-2 text-xs tracking-wide uppercase">
              {es.requests.infobox}
            </h3>
            <ul className="flex flex-col gap-0.5">
              {properties.map((property) => {
                const label = `${property.label}${property.value ? `: ${property.value}` : ""}`;
                return (
                  <li key={property.id}>
                    {property.known ? (
                      <span className="text-wiki-muted flex items-center gap-2">
                        <CheckIcon size={14} aria-label={es.requests.knownMark} /> {label}
                      </span>
                    ) : (
                      <label className="flex items-center gap-2">
                        <input
                          type="checkbox"
                          disabled={!property.revealable}
                          checked={chosen.has(property.id)}
                          onChange={(event) => toggle(property.id, event.target.checked)}
                        />
                        {label}
                        {!property.revealable && (
                          <span className="text-wiki-muted text-xs">
                            ({es.requests.columnHidden})
                          </span>
                        )}
                      </label>
                    )}
                  </li>
                );
              })}
            </ul>
          </>
        )}
        {images.length > 0 && (
          <>
            <h3 className="text-wiki-muted mt-2 text-xs tracking-wide uppercase">
              {es.requests.images}
            </h3>
            <ul className="flex flex-col gap-0.5">
              {images.map((image) => (
                <li key={image.id}>
                  {image.known ? (
                    <span className="text-wiki-muted flex items-center gap-2">
                      <CheckIcon size={14} aria-label={es.requests.knownMark} /> {image.label}
                    </span>
                  ) : (
                    <label className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        checked={chosen.has(image.id)}
                        onChange={(event) => toggle(image.id, event.target.checked)}
                      />
                      {image.label}
                    </label>
                  )}
                </li>
              ))}
            </ul>
          </>
        )}
      </section>

      <fieldset className="flex flex-col gap-1">
        <legend className="mb-1 font-bold">{es.requests.toWhom}</legend>
        <label className="flex items-center gap-2">
          <input
            type="radio"
            checked={mode === "requester"}
            onChange={() => setMode("requester")}
          />
          {es.requests.onlyRequester(who)}
        </label>
        <label className="flex items-center gap-2">
          <input
            type="radio"
            checked={mode === "playthrough"}
            onChange={() => setMode("playthrough")}
          />
          {es.requests.wholePlaythrough(review.playthrough.name)}
        </label>
        <label className="flex items-center gap-2">
          <input type="radio" checked={mode === "some"} onChange={() => setMode("some")} />
          {es.requests.someCharacters}
        </label>
        {mode === "some" && (
          <div className="flex flex-col gap-0.5 pl-6">
            {review.participations.map((participation) => (
              <label key={participation.id} className="flex items-center gap-2 text-xs">
                <input
                  type="checkbox"
                  checked={some.has(participation.id)}
                  disabled={participation.id === request.participationId}
                  onChange={(event) => {
                    const next = new Set(some);
                    if (event.target.checked) next.add(participation.id);
                    else next.delete(participation.id);
                    setSome(next);
                  }}
                />
                {participation.label}
              </label>
            ))}
          </div>
        )}
      </fieldset>

      <label className="flex flex-col gap-1">
        {es.requests.gmMessage}
        <textarea
          maxLength={1000}
          rows={2}
          value={message}
          onChange={(event) => setMessage(event.target.value)}
          placeholder={es.requests.gmMessagePlaceholder}
          className={field}
        />
      </label>

      {error && (
        <p role="alert" className="text-wiki-danger text-xs">
          {error}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <button
          type="submit"
          disabled={busy || nothingLeft || (!anyChosen && !pageChosen)}
          className="bg-wiki-accent text-wiki-bg rounded-wiki px-3 py-1 font-bold disabled:opacity-50"
        >
          {busy ? es.requests.resolving : es.requests.revealChosen}
        </button>
        <button
          type="button"
          disabled={busy || nothingLeft}
          onClick={() => submit(true, everything())}
          className="border-wiki-accent text-wiki-accent rounded-wiki border px-3 py-1 disabled:opacity-50"
        >
          {es.requests.revealAll}
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={() => submit(false, new Set())}
          className="border-wiki-danger text-wiki-danger rounded-wiki border px-3 py-1 disabled:opacity-50"
        >
          {es.requests.reject}
        </button>
      </div>
    </form>
  );
}
