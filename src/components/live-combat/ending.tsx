"use client";

import { useState } from "react";
import { BandaidsIcon } from "@/components/icons/bandaids";
import { BedIcon } from "@/components/icons/bed";
import { CheckIcon } from "@/components/icons/check";
import { SwordIcon } from "@/components/icons/sword";
import { es } from "@/i18n/es";
import { lower } from "@/lib/live-combat/fight";
import type { Fight, Summary, SummaryRow } from "@/lib/live-combat/types";
import { restParty } from "@/server/actions/live-combat";
import { list, Note, SectionTitle } from "./parts";
import type { LiveCombat } from "./use-live-combat";

const t = es.liveCombat.end;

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
  onClosed: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const { count } = es.liveCombat;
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
    if (!done?.ok) return live.setNotice(done?.error ?? es.liveCombat.errors.generic);
    live.commit(es.liveCombat.did.rest, (f) => {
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
  const again = async () => {
    setBusy(true);
    const closed = await live.close();
    setBusy(false);
    if (closed) onClosed();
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
        <Rows title={es.liveCombat.setup.party} rows={summary.party} />
        <Rows title={es.liveCombat.setup.enemies} rows={summary.enemies} />
      </div>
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
          onClick={() => void again()}
          className={`btn btn-lg max-md:w-full ${summary.rested ? "btn-primary" : ""}`}
        >
          <SwordIcon size={18} />
          {t.again}
        </button>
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
