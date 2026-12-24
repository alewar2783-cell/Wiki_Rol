"use client";

import Link from "next/link";
import { useState } from "react";
import { BandaidsIcon } from "@/components/icons/bandaids";
import { CheckIcon } from "@/components/icons/check";
import { EyeIcon } from "@/components/icons/eye";
import { EyeSlashIcon } from "@/components/icons/eye-slash";
import { DiceFiveIcon } from "@/components/icons/dice-five";
import { InfoIcon } from "@/components/icons/info";
import { PlusIcon } from "@/components/icons/plus";
import { SwordIcon } from "@/components/icons/sword";
import { IconButton } from "@/components/shell/ui";
import { esLiveCombat } from "@/i18n/live-combat";
import type { FighterInput } from "@/lib/live-combat/fight";
import { lower } from "@/lib/live-combat/fight";
import { MAX_FIGHTERS } from "@/lib/live-combat/schema";
import type { CombatDesk } from "@/server/queries/live-combat";
import { Catalog, type Incoming } from "./catalog";
import { PastNotes } from "./notes";
import { Avatar, Count, list, Note } from "./parts";

const t = esLiveCombat.setup;
const rt = esLiveCombat.room;
type Enemy = Incoming & { key: string; hidden: boolean };

/** Armar la pelea: quiénes van del grupo y contra quiénes. */
export function Setup({
  worldSlug,
  desk,
  onStart,
  onSimulate,
}: {
  worldSlug: string;
  desk: CombatDesk;
  onStart: (fighters: FighterInput[]) => Promise<boolean>;
  /** La misma pelea, jugada sola: se decide después si va a la partida. */
  onSimulate: (fighters: FighterInput[]) => Promise<void>;
}) {
  const { past, room } = desk;
  // Cada personaje, su color: así se distinguen de un vistazo
  const party = desk.party.map((one, index) => ({
    ...one,
    fighter: { ...one.fighter, tone: (index % 7) + 1 },
  }));
  // Un personaje sin jugador lo suma el GM a mano
  const [out, setOut] = useState(
    () => new Set(party.filter((one) => !one.hasPlayer).map((one) => one.participationId)),
  );
  const [enemies, setEnemies] = useState<Enemy[]>(() =>
    (room?.enemies ?? []).map((one) => ({ ...one, key: crypto.randomUUID() })),
  );
  const [starting, setStarting] = useState(false);

  const going = party.filter((one) => !out.has(one.participationId));
  const total = going.length + enemies.reduce((sum, one) => sum + one.count, 0);

  const add = (incoming: Incoming[]) =>
    setEnemies((current) => {
      const next = [...current];
      for (const { fighter, count } of incoming) {
        const at = next.findIndex(
          (one) => !one.hidden && JSON.stringify(one.fighter) === JSON.stringify(fighter),
        );
        const same = next[at];
        if (same) next[at] = { ...same, count: Math.min(20, same.count + count) };
        else next.push({ key: crypto.randomUUID(), fighter, count, hidden: false });
      }
      return next;
    });
  const step = (key: string, by: number) =>
    setEnemies((current) =>
      current.flatMap((one) => {
        if (one.key !== key) return [one];
        const count = one.count + by;
        return count > 0 ? [{ ...one, count }] : [];
      }),
    );
  /** De varios iguales se esconde uno solo. */
  const hide = (key: string) =>
    setEnemies((current) =>
      current.flatMap((one) => {
        if (one.key !== key) return [one];
        if (one.hidden || one.count === 1) return [{ ...one, hidden: !one.hidden }];
        return [
          { ...one, count: one.count - 1 },
          { ...one, key: crypto.randomUUID(), count: 1, hidden: true },
        ];
      }),
    );

  const fighters = () => [
    ...going.map(({ fighter, participationId }): FighterInput => ({
      ...fighter,
      side: "party",
      effects: (past.lasting.find((one) => one.pj === participationId)?.effects ?? []).map(
        (one) => ({ ...one, rounds: null, until: null, causes: {} }),
      ),
    })),
    ...enemies.flatMap(({ fighter, count, hidden }) =>
      Array.from({ length: count }, (): FighterInput => ({ ...fighter, side: "enemy", hidden })),
    ),
  ];
  const start = async () => {
    setStarting(true);
    if (!(await onStart(fighters()))) setStarting(false);
  };
  const simulate = async () => {
    setStarting(true);
    await onSimulate(fighters());
    setStarting(false);
  };
  const notReady = starting || going.length === 0 || enemies.length === 0 || total > MAX_FIGHTERS;

  const lasting = past.lasting.flatMap((one) =>
    one.effects.map((effect) => `${one.name}: ${lower(effect.name)}`),
  );

  return (
    <div className="flex flex-col gap-2">
      <div className="pane-lg:grid-cols-[minmax(17rem,23rem)_minmax(0,1fr)] grid items-start gap-2">
        <section className="wiki-glass flex min-w-0 flex-col gap-5 p-3 md:p-4">
          <div>
            <h2 className="mb-2 text-lg font-bold">{t.party}</h2>
            {party.length === 0 && <p className="text-wiki-muted text-sm">{t.noParty}</p>}
            <div className="grid grid-cols-[repeat(auto-fill,minmax(10.5rem,1fr))] gap-1.5">
              {party.map(({ participationId, fighter, hasPlayer, noHp }) => {
                const goes = !out.has(participationId);
                const Mark = goes ? CheckIcon : PlusIcon;
                return (
                  <button
                    key={participationId}
                    type="button"
                    aria-pressed={goes}
                    title={goes ? t.goes : t.stays}
                    onClick={() =>
                      setOut((current) => {
                        const next = new Set(current);
                        if (!next.delete(participationId)) next.add(participationId);
                        return next;
                      })
                    }
                    className={`border-wiki-glass-line bg-wiki-control flex min-h-13 min-w-0 items-center gap-2.5 rounded-xl border px-2.5 py-2 text-left hover:border-(--wiki-focus) ${goes ? "" : "border-dashed opacity-60"}`}
                  >
                    <Avatar of={{ name: fighter.name, icon: null, tone: fighter.tone, pj: true }} />
                    <span className="min-w-0 flex-1">
                      <b className="block text-sm leading-tight">{fighter.name}</b>
                      <small className="text-wiki-muted block text-xs">
                        {noHp ? t.noHp : t.hpOf(fighter.hp, fighter.hpMax)}
                        {!hasPlayer && ` · ${lower(t.noPlayer)}`}
                      </small>
                    </span>
                    <Mark
                      size={15}
                      className={`shrink-0 ${goes ? "text-wiki-success" : "text-wiki-muted"}`}
                    />
                  </button>
                );
              })}
            </div>
            {lasting.length > 0 && (
              <div className="mt-2">
                <Note icon={BandaidsIcon}>
                  <span className="min-w-0 flex-1">{t.lasting(list(lasting))}</span>
                </Note>
              </div>
            )}
          </div>
          <div>
            <h2 className="mb-1 text-lg font-bold">{t.enemies}</h2>
            {room && (
              <div className="mb-2 flex flex-col gap-1.5">
                <Note icon={InfoIcon}>
                  <span className="min-w-0 flex-1">
                    {[
                      room.enemies.length > 0
                        ? rt.from(room.origin.room)
                        : rt.empty(room.origin.room),
                      ...(enemies.some((one) => one.hidden) ? [rt.hidden] : []),
                      ...room.guessed.map(([name, beast]) => rt.guessed(name, beast)),
                      ...(room.unknown.length > 0 ? [rt.unknown(list(room.unknown))] : []),
                    ].join(" ")}
                  </span>
                </Note>
                {enemies.some((one) => one.hidden) && (
                  <button
                    type="button"
                    onClick={() =>
                      setEnemies((current) => current.map((one) => ({ ...one, hidden: false })))
                    }
                    className="btn btn-sm self-start max-md:h-11"
                  >
                    <EyeIcon size={16} />
                    {rt.showAll}
                  </button>
                )}
              </div>
            )}
            {enemies.length === 0 && <p className="text-wiki-muted text-sm">{t.noEnemies}</p>}
            <ul className="divide-wiki-line divide-y">
              {enemies.map(({ key, fighter, count, hidden }) => (
                <li key={key} className="flex items-center gap-2 py-1.5">
                  <Avatar
                    of={{
                      name: fighter.name,
                      icon: fighter.icon ?? null,
                      tone: fighter.tone ?? 8,
                    }}
                  />
                  <span className="min-w-0 flex-1">
                    <b className="block text-sm leading-tight">{fighter.name}</b>
                    <small className="text-wiki-muted block text-xs">
                      {t.hpMax(fighter.hpMax)}
                      {hidden && ` · ${t.hiddenNote}`}
                    </small>
                  </span>
                  <IconButton
                    icon={hidden ? EyeSlashIcon : EyeIcon}
                    label={
                      hidden
                        ? esLiveCombat.desk.showTo(fighter.name)
                        : esLiveCombat.desk.hideFrom(fighter.name)
                    }
                    onClick={() => hide(key)}
                    className={hidden ? "text-wiki-gm! bg-wiki-gm-tint" : ""}
                  />
                  <Count value={count} label={t.amount} onStep={(by) => step(key, by)} />
                </li>
              ))}
            </ul>
          </div>
        </section>
        <section className="wiki-glass min-w-0 p-3 md:p-4">
          <Catalog
            worldSlug={worldSlug}
            lib={desk.lib}
            saved={desk.saved}
            roster={desk.roster}
            onAdd={add}
          />
          {desk.lib.species.length === 0 && (
            <Link href={`/w/${worldSlug}/bestiario`} className="btn mt-3">
              {t.goBestiary}
            </Link>
          )}
        </section>
      </div>
      {past.last && past.last.notes.length > 0 && (
        <details className="wiki-glass px-4 py-2">
          <summary className="text-wiki-link flex min-h-9 cursor-pointer items-center text-sm">
            {esLiveCombat.notes.ofLast}
          </summary>
          <div className="pb-2">
            <PastNotes notes={past.last.notes} />
          </div>
        </details>
      )}
      <div className="bg-wiki-canvas border-wiki-glass-line-strong rounded-wiki-panel sticky -bottom-8 z-10 flex flex-wrap items-center justify-end gap-x-4 gap-y-1 border p-2 max-md:pr-20">
        {total > MAX_FIGHTERS ? (
          <p className="text-wiki-danger text-sm">{t.tooMany}</p>
        ) : (
          past.last && (
            <p className="text-wiki-muted pane-md:block hidden min-w-0 flex-1 truncate text-sm">
              {t.last(list(past.last.enemies), esLiveCombat.count.rounds(past.last.rounds))}
            </p>
          )
        )}
        <button
          type="button"
          disabled={notReady}
          onClick={() => void simulate()}
          className="btn btn-lg text-base"
        >
          <DiceFiveIcon size={20} />
          {esLiveCombat.sim.open}
        </button>
        <button
          type="button"
          disabled={notReady}
          onClick={() => void start()}
          className="btn btn-primary btn-lg text-base font-bold"
        >
          <SwordIcon size={20} />
          {t.start(enemies.length > 0 ? total : 0)}
        </button>
      </div>
    </div>
  );
}
