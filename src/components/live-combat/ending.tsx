"use client";

import { useState } from "react";
import { BandaidsIcon } from "@/components/icons/bandaids";
import { BedIcon } from "@/components/icons/bed";
import { CastleTurretIcon } from "@/components/icons/castle-turret";
import { CheckIcon } from "@/components/icons/check";
import { SwordIcon } from "@/components/icons/sword";
import { esLiveCombat } from "@/i18n/live-combat";
import { lower } from "@/lib/live-combat/fight";
import type { Fight, Summary, SummaryRow } from "@/lib/live-combat/types";
import { restParty } from "@/server/actions/live-combat";
import { PastNotes } from "./notes";
import { list, Note, SectionTitle } from "./parts";
import type { LiveCombat } from "./use-live-combat";

const t = esLiveCombat.end;

/** Cómo terminó, descansar y armar otra. */
export function Ending({
  worldSlug,
  fight,
  summary,
  live,
  onClosed,
}: {
  worldSlug: string;
  fight: Fight;
  summary: Summary;
  live: LiveCombat;
  /** `next`: a dónde ir; null, a armar otra. */
  onClosed: (next: string | null) => void;
}) {
  const [busy, setBusy] = useState(false);
  const { count } = esLiveCombat;
  const lasting = summary.lasting.flatMap((one) =>
    one.effects.map((effect) => `${one.name}: ${lower(effect.name)}`),
  );

  const rest = async () => {
    setBusy(true);
    const done = await restParty({
      worldSlug,
      participationIds: fight.people.flatMap((c) => c.pj ?? []),
    }).catch(() => null);
    setBusy(false);
    if (!done?.ok) return live.setNotice(done?.error ?? esLiveCombat.errors.generic);
    live.commit(esLiveCombat.did.rest, (f) => {
      for (const c of f.people) {
        if (!c.pj) continue;
        c.hp = c.hpMax;
        c.mana = c.manaMax;
        c.charges = [];
      }
      if (!f.summary) return;
      f.summary.rested = true;
      for (const row of f.summary.party) if (row.pj) row.hp = row.max;
    });
  };
  const { origin } = fight;
  const close = async (next: string | null) => {
    setBusy(true);
    const closed = await live.close();
    setBusy(false);
    if (closed) onClosed(next);
  };

  return (
    <section className="wiki-glass mx-auto flex w-full max-w-3xl flex-col gap-4 p-4 md:p-6">
      <div>
        <h2 className="text-2xl font-bold">{t.title}</h2>
        <p className="text-wiki-muted">
          {t.detail(count.rounds(summary.rounds), count.minutes(summary.minutes))}
        </p>
      </div>
      <div className="pane-md:grid-cols-2 grid gap-x-6 gap-y-3">
        <Rows title={esLiveCombat.setup.party} rows={summary.party} />
        <Rows title={esLiveCombat.setup.enemies} rows={summary.enemies} />
      </div>
      {summary.notes && summary.notes.length > 0 && (
        <section>
          <SectionTitle className="mb-1">{esLiveCombat.notes.ofFight}</SectionTitle>
          <PastNotes notes={summary.notes} />
        </section>
      )}
      {lasting.length > 0 && !summary.rested && (
        <Note icon={BandaidsIcon}>
          <span className="min-w-0 flex-1">{t.lasting(list(lasting))}</span>
        </Note>
      )}
      {summary.rested && (
        <Note icon={CheckIcon} tone="ok" live>
          <span className="min-w-0 flex-1">{t.rested}</span>
        </Note>
      )}
      {origin && <p className="text-wiki-muted text-sm">{esLiveCombat.room.closes(origin.room)}</p>}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          disabled={busy || summary.rested}
          title={t.restHint}
          onClick={() => void rest()}
          className={`btn btn-lg max-md:w-full ${summary.rested ? "" : "btn-primary"}`}
        >
          <BedIcon size={18} />
          {t.rest}
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={() => void close(null)}
          className={`btn btn-lg max-md:w-full ${summary.rested ? "btn-primary" : ""}`}
        >
          <SwordIcon size={18} />
          {t.again}
        </button>
        {origin && (
          <button
            type="button"
            disabled={busy}
            onClick={() =>
              void close(
                `/w/${worldSlug}/mazmorras/${origin.dungeonId}?piso=${origin.floorId}&sala=${origin.roomId}`,
              )
            }
            className="btn btn-lg max-md:w-full"
          >
            <CastleTurretIcon size={18} />
            {esLiveCombat.room.back}
          </button>
        )}
      </div>
    </section>
  );
}

const Rows = ({ title, rows }: { title: string; rows: SummaryRow[] }) => (
  <div>
    <SectionTitle className="mb-1">{title}</SectionTitle>
    <ul>
      {rows.map((row, index) => (
        <li key={index} className="flex flex-wrap justify-between gap-x-3 py-1">
          <b>{row.name}</b>
          <span className="text-wiki-soft text-sm">
            {row.pj
              ? t.hpOf(row.word, row.hp, row.max)
              : row.hidden
                ? t.neverSeen(row.word)
                : row.word}
          </span>
        </li>
      ))}
    </ul>
  </div>
);
