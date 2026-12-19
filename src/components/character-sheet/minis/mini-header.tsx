"use client";

import { StarIcon } from "@/components/icons/star";
import { StarFillIcon } from "@/components/icons/star-fill";
import Link from "next/link";
import { useRouter } from "@/components/panels/panel-context";
import { useState, useTransition } from "react";
import { es } from "@/i18n/es";
import { durationText, MINI_NAME_MAX, type MiniDurationKind } from "@/lib/sheets/minis";
import type { SheetView } from "@/lib/sheets/variables";
import {
  assignMini,
  deleteMini,
  dismissMini,
  type MiniOutcome,
  releaseMini,
  restoreMini,
  saveMiniAsModel,
  updateMini,
  type MiniPatch,
} from "@/server/actions/minis";

// Lo de arriba de la pantalla de una mini-ficha: volver al dueño, nombre, duración, estrella y las acciones de su vida
// (despedir, traer de vuelta, soltar, asignar y borrar). Quién puede cada cosa lo decide la base; aquí solo se esconde
// lo que no corresponde. Una despedida se puede mirar y traer de vuelta, nada más.

const button =
  "border-wiki-border hover:bg-wiki-hover rounded-wiki border px-2 py-1 text-sm disabled:opacity-50";
const field = "border-wiki-border bg-wiki-bg rounded-wiki border px-2 py-1 text-sm";

type DurationChoice = MiniDurationKind | "none";

export function MiniHeader({
  worldSlug,
  sheet,
  ownerSheetHref,
  isGm,
  canEdit,
  participations,
}: {
  worldSlug: string;
  sheet: SheetView;
  /** Adónde vuelve: la ficha del dueño o la lista de fichas si está suelta. */
  ownerSheetHref: string | null;
  isGm: boolean;
  /** Quien maneja esta mini-ficha: su dueño o el GM (fuera de «Ver como…»). */
  canEdit: boolean;
  /** Los personajes de la partida, para que el GM asigne. */
  participations: { id: string; name: string }[];
}) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const [ownerChoice, setOwnerChoice] = useState(participations[0]?.id ?? "");
  const [saved, setSaved] = useState(false);
  const info = sheet.mini;
  if (!info) return null;
  const t = es.minis.header;
  // Un modelo del catálogo se maneja con la pantalla de ficha; aquí solo se vuelve al catálogo
  if (sheet.kind === "model") {
    return (
      <div data-testid="mini-header" className="flex flex-col gap-1">
        <Link
          href={`/w/${worldSlug}/catalogo?tab=minifichas`}
          className="text-wiki-link text-sm hover:underline"
        >
          {t.backToCatalog}
        </Link>
        <p className="text-wiki-muted text-sm">{t.model}</p>
      </div>
    );
  }
  const editable = canEdit && !info.dismissed;

  const run = (task: () => Promise<MiniOutcome>) => {
    setError(null);
    startTransition(async () => {
      const outcome = await task();
      if (outcome.ok) router.refresh();
      else setError(outcome.error);
    });
  };
  const patch = (change: MiniPatch) =>
    run(() => updateMini({ worldSlug, id: sheet.id, patch: change }));
  const act = (action: typeof dismissMini) => run(() => action({ worldSlug, id: sheet.id }));

  const choice: DurationChoice = info.durationKind ?? "none";
  const changeDuration = (next: DurationChoice) => {
    if (next === "none") patch({ durationKind: null });
    else if (next === "rest") patch({ durationKind: "rest" });
    else patch({ durationKind: "rounds", roundsLeft: info.roundsLeft ?? 3 });
  };
  const duration = durationText(info.durationKind, info.roundsLeft);

  return (
    <div data-testid="mini-header" className="flex flex-col gap-2">
      <Link
        href={ownerSheetHref ?? `/w/${worldSlug}/fichas`}
        className="text-wiki-link text-sm hover:underline"
      >
        {info.ownerCharacterName ? t.backTo(info.ownerCharacterName) : t.backToSheets}
      </Link>
      {info.dismissed && (
        <p role="status" className="text-wiki-warning text-sm">
          {t.dismissed}
        </p>
      )}
      <div className="flex flex-wrap items-center gap-2">
        {editable && (
          <>
            <label className="flex items-center gap-1 text-sm">
              <span className="text-wiki-muted">{t.name}</span>
              <input
                type="text"
                defaultValue={info.name}
                maxLength={MINI_NAME_MAX}
                aria-label={t.name}
                className={`${field} w-48`}
                onBlur={(event) => {
                  const next = event.target.value.trim();
                  if (next && next !== info.name) patch({ name: next });
                  else event.target.value = info.name;
                }}
              />
            </label>
            <label className="flex items-center gap-1 text-sm">
              <span className="text-wiki-muted">{t.duration}</span>
              <select
                value={choice}
                aria-label={t.duration}
                className={field}
                onChange={(event) => changeDuration(event.target.value as DurationChoice)}
              >
                <option value="rounds">{t.rounds}</option>
                <option value="rest">{t.rest}</option>
                <option value="none">{t.noDuration}</option>
              </select>
            </label>
            {choice === "rounds" && (
              <input
                type="number"
                min={0}
                max={9999}
                step={1}
                defaultValue={info.roundsLeft ?? 0}
                aria-label={t.roundsCount}
                className={`${field} w-20`}
                onBlur={(event) => {
                  const next = Number(event.target.value);
                  if (Number.isInteger(next) && next !== info.roundsLeft) {
                    patch({ roundsLeft: next });
                  }
                }}
              />
            )}
            <button
              type="button"
              aria-pressed={info.starred}
              aria-label={info.starred ? t.unstar : t.star}
              title={info.starred ? t.unstar : t.star}
              disabled={pending}
              onClick={() => patch({ starred: !info.starred })}
              className="text-wiki-muted hover:text-wiki-accent rounded-wiki p-1 disabled:opacity-50"
            >
              {info.starred ? (
                <StarFillIcon size={18} aria-hidden />
              ) : (
                <StarIcon size={18} aria-hidden />
              )}
            </button>
          </>
        )}
        {!editable && duration && (
          <span className="text-wiki-muted text-sm">
            {t.duration}: {duration}
          </span>
        )}
      </div>
      {canEdit && (
        <div className="flex flex-wrap items-center gap-2">
          {info.dismissed ? (
            <button
              type="button"
              disabled={pending}
              className={button}
              onClick={() => act(restoreMini)}
            >
              {t.restore}
            </button>
          ) : (
            <button
              type="button"
              disabled={pending}
              className={button}
              onClick={() => act(dismissMini)}
            >
              {t.dismiss}
            </button>
          )}
          {info.ownerParticipationId && (
            <button
              type="button"
              disabled={pending}
              className={button}
              onClick={() => act(releaseMini)}
            >
              {t.release}
            </button>
          )}
          <button
            type="button"
            disabled={pending}
            className={`${button} text-wiki-danger`}
            onClick={() => {
              if (!window.confirm(t.removeConfirm(info.name))) return;
              run(async () => {
                const outcome = await deleteMini({ worldSlug, id: sheet.id });
                if (outcome.ok) router.push(ownerSheetHref ?? `/w/${worldSlug}/fichas`);
                return outcome;
              });
            }}
          >
            {t.remove}
          </button>
          {isGm && (
            <button
              type="button"
              disabled={pending}
              className={button}
              onClick={() =>
                run(async () => {
                  const outcome = await saveMiniAsModel({ worldSlug, id: sheet.id });
                  if (outcome.ok) setSaved(true);
                  return outcome;
                })
              }
            >
              {t.saveAsModel}
            </button>
          )}
          {isGm && participations.length > 0 && (
            <span className="flex items-center gap-1">
              <select
                value={ownerChoice}
                aria-label={t.assignTo}
                className={field}
                onChange={(event) => setOwnerChoice(event.target.value)}
              >
                {participations.map((one) => (
                  <option key={one.id} value={one.id}>
                    {one.name}
                  </option>
                ))}
              </select>
              <button
                type="button"
                disabled={pending || !ownerChoice || ownerChoice === info.ownerParticipationId}
                className={button}
                onClick={() =>
                  run(() =>
                    assignMini({ worldSlug, id: sheet.id, ownerParticipationId: ownerChoice }),
                  )
                }
              >
                {t.assign}
              </button>
            </span>
          )}
        </div>
      )}
      {saved && (
        <p role="status" className="text-wiki-muted text-sm">
          {t.savedAsModel}
        </p>
      )}
      {error && (
        <p role="alert" className="text-wiki-danger text-sm">
          {error}
        </p>
      )}
    </div>
  );
}
