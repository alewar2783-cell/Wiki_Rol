"use client";

import { useCallback, useMemo, useRef, useState } from "react";
import { esRoulette } from "@/i18n/roulette";
import {
  maskedOutcome,
  openOutcome,
  type Outcome,
  type PlayerView,
  type PublicSkill,
} from "@/lib/roulette";
import { fetchPlayerRoulette, pullRoulette } from "@/server/actions/roulette";
import { findMode } from "./modes/registry";
import "./roulette.css";
import { Sheet } from "./sheet";
import { SkillCard } from "./skill-card";
import { SkillRow } from "./skill-row";
import { useLiveRow } from "./use-live-row";

const t = esRoulette;

type Result = Extract<PlayerView, { state: "result" }>;

/** Una carta de verdad: el jugador ve lo que hay en cada una para poder elegir. */
const toCard = (view: Extract<PlayerView, { state: "offer" }>) =>
  view.options.map((skill, index) => openOutcome(view, `card-${index}`, skill));

/** Lo que ve un jugador: su turno, lo que le salió y lo que ya tiene. */
export function PlayerRouletteScreen({
  worldSlug,
  participationId,
  initial,
  readOnly,
}: {
  worldSlug: string;
  participationId: string;
  initial: PlayerView;
  readOnly: boolean;
}) {
  const [view, setView] = useState(initial);
  // Lo que ya estaba al entrar no se vuelve a girar
  const [seen, setSeen] = useState(initial.state === "result" ? initial.id : "");
  const [shown, setShown] = useState<Result | null>(null);
  const [detail, setDetail] = useState<PublicSkill | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [stale, setStale] = useState(false);
  const last = useRef(0);
  const sending = useRef(false);

  const reload = useCallback(async () => {
    last.current += 1;
    const mine = last.current;
    const fresh = await fetchPlayerRoulette(worldSlug).catch(() => null);
    if (mine !== last.current) return; // ya se pidió otra después
    setStale(fresh === null);
    // Si no cambió nada queda el mismo objeto: uno nuevo haría empezar de nuevo la animación
    if (fresh) setView((now) => (JSON.stringify(now) === JSON.stringify(fresh) ? now : fresh));
  }, [worldSlug]);
  useLiveRow(
    "roulette_views",
    "participation_id",
    participationId,
    useCallback(() => void reload(), [reload]),
  );

  const pull = async (choice: number | null) => {
    if (sending.current || readOnly) return;
    sending.current = true;
    setError(null);
    last.current += 1; // una lectura en camino ya quedó vieja
    const done = await pullRoulette({ worldSlug, choice }).catch(() => null);
    sending.current = false;
    if (done?.ok) setView(done.view);
    else {
      setError(done?.error ?? t.errors.generic);
      void reload();
    }
  };

  const fresh = view.state === "result" && view.id !== seen ? view : null;
  // Una carta elegida ya se dio vuelta: no hay nada que girar
  const spinning = fresh && !(fresh.mode === "draft" && fresh.kind !== "sacrifice") ? fresh : null;
  const opened = shown ?? (fresh && !spinning ? fresh : null);
  const reveal = useCallback(() => {
    if (!fresh) return;
    setSeen(fresh.id);
    setShown(fresh);
  }, [fresh]);
  const close = () => {
    if (opened) setSeen(opened.id);
    setShown(null);
    setDetail(null);
  };

  const outcome = useMemo<Outcome | null>(
    () => spinning && maskedOutcome(spinning, spinning.id, spinning.skill),
    [spinning],
  );
  const offer = useMemo(() => (view.state === "offer" ? toCard(view) : null), [view]);
  const stage = view.state === "turn" || view.state === "offer" ? view : spinning;
  const Mode = stage && findMode(stage.mode).Component;
  // Mientras gira, lo nuevo no aparece todavía en su lista
  const mine = spinning ? view.mine.filter((skill) => skill.id !== spinning.skill.id) : view.mine;
  const card = opened?.skill ?? detail;

  return (
    <div className="roulette mx-auto flex w-full max-w-2xl flex-col gap-3">
      <h1 className="text-2xl font-bold">{t.title}</h1>
      {stale && (
        <p role="status" className="text-wiki-warning text-sm">
          {t.errors.stale}
        </p>
      )}
      {error && (
        <p role="alert" className="text-wiki-danger text-sm">
          {error}
        </p>
      )}
      <section className="wiki-glass flex min-h-64 flex-col items-center justify-center p-3">
        {stage && Mode ? (
          <>
            <h2 className="text-center text-2xl font-bold" aria-live="polite">
              {view.state === "turn"
                ? t.player.yourTurn
                : view.state === "offer"
                  ? t.player.pick
                  : t.player.rolling}
            </h2>
            {readOnly && view.state !== "result" && (
              <p className="text-wiki-muted text-sm">{t.player.readOnly}</p>
            )}
            <div className="w-full" inert={readOnly}>
              <Mode
                key={`${stage.mode}:${view.state}:${outcome?.entryId ?? ""}`}
                outcome={outcome}
                eligibleRanks={outcome?.eligibleRanks ?? stage.eligible}
                onDraw={() => void pull(null)}
                onRevealed={reveal}
                draft={{
                  count: view.state === "turn" ? (view.cards ?? 1) : 1,
                  offer,
                  onDeal: () => void pull(null),
                  onChoose: (one) => void pull(offer?.indexOf(one) ?? null),
                }}
              />
            </div>
          </>
        ) : (
          <div className="flex flex-col gap-2 p-6 text-center">
            <h2 className="text-xl font-bold">{t.player.idleTitle}</h2>
            <p className="text-wiki-muted">{t.player.idle}</p>
          </div>
        )}
      </section>
      <section className="wiki-glass p-4">
        <h2 className="text-lg font-bold">{t.player.mine}</h2>
        {mine.length === 0 ? (
          <p className="text-wiki-muted text-sm">{t.player.none}</p>
        ) : (
          <ul className="divide-wiki-line divide-y">
            {mine.map((skill) => (
              <SkillRow key={skill.id} skill={skill} onOpen={() => setDetail(skill)} />
            ))}
          </ul>
        )}
      </section>
      {card && (
        <Sheet
          variant="card"
          title={card.name}
          onClose={close}
          footer={
            <button type="button" className="btn btn-primary btn-lg w-full" onClick={close}>
              {opened ? t.player.inSheet : t.close}
            </button>
          }
        >
          <SkillCard skill={card} {...(opened ? { kind: opened.kind } : {})} />
        </Sheet>
      )}
    </div>
  );
}
