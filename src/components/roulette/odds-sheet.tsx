import { ArrowCounterClockwiseIcon } from "@/components/icons/arrow-counter-clockwise";
import { FloppyDiskIcon } from "@/components/icons/floppy-disk";
import { useState, type ReactNode } from "react";
import {
  DEFAULT_ODDS,
  EXTRA_TABLE_IDS,
  PITY_EVERY_MAX,
  PITY_EVERY_MIN,
  RANKS,
  SACRIFICE_STEPS,
  isValidPityEvery,
  isValidSteps,
  isValidTable,
  percents,
  sacrificeCounts,
  type ExtraTableId,
  type OddsConfig,
  type Rank,
  type RankTable,
  type TableId,
} from "@/lib/roulette";
import { esRoulette } from "@/i18n/roulette";
import { RankBadge } from "./rank-badge";
import { Sheet } from "./sheet";
import { SMALL_BUTTON } from "./skill-row";

const words = esRoulette;

type Props = {
  odds: OddsConfig;
  /** true si ya hay probabilidades guardadas para esta partida. */
  isCustom: boolean;
  onSave: (odds: OddsConfig) => void;
  onRestoreDefault: () => void;
  onClose: () => void;
};

/** Lo que se está editando: todo como texto, para poder escribir con libertad (vacío, coma decimal…). */
type Draft = {
  tables: Record<TableId, Record<Rank, string>>;
  names: Record<ExtraTableId, string>;
  countsForPity: Record<ExtraTableId, boolean>;
  pityEvery: string;
  steps: Record<number, string[]>;
};

const FIELD =
  "rounded-wiki border bg-wiki-canvas min-h-11 px-2 py-1.5 text-base md:min-h-9 md:text-sm outline-none placeholder:text-wiki-muted focus:border-wiki-accent";
const PRIMARY = "btn btn-primary btn-lg";
const DANGER_OUTLINE = "btn btn-danger btn-lg";

function weightText(weight: number | undefined): string {
  return weight === undefined || weight === 0 ? "" : String(weight);
}

function toDraft(odds: OddsConfig): Draft {
  const table = (source: RankTable) =>
    Object.fromEntries(RANKS.map((rank) => [rank, weightText(source[rank])])) as Record<
      Rank,
      string
    >;
  return {
    tables: {
      normal: table(odds.tables.normal),
      pity: table(odds.tables.pity),
      extra1: table(odds.tables.extra1),
      extra2: table(odds.tables.extra2),
    },
    names: { ...odds.names },
    countsForPity: { ...odds.countsForPity },
    pityEvery: String(odds.pityEvery),
    steps: Object.fromEntries(
      sacrificeCounts().map((count) => [
        count,
        Array.from({ length: SACRIFICE_STEPS }, (_, step) =>
          weightText(odds.sacrificeWeights[count]?.[step]),
        ),
      ]),
    ),
  };
}

/** Texto a número: vacío vale 0 y se acepta la coma decimal. NaN si no es un número. */
function toNumber(text: string): number {
  const clean = text.trim().replace(",", ".");
  return clean === "" ? 0 : Number(clean);
}

function draftTable(values: Record<Rank, string>): RankTable {
  const table: RankTable = {};
  for (const rank of RANKS) {
    const weight = toNumber(values[rank]);
    if (weight !== 0) table[rank] = weight;
  }
  return table;
}

function fromDraft(draft: Draft): OddsConfig {
  return {
    tables: {
      normal: draftTable(draft.tables.normal),
      pity: draftTable(draft.tables.pity),
      extra1: draftTable(draft.tables.extra1),
      extra2: draftTable(draft.tables.extra2),
    },
    names: Object.fromEntries(
      EXTRA_TABLE_IDS.map((id) => [id, draft.names[id].trim() || DEFAULT_ODDS.names[id]]),
    ) as Record<ExtraTableId, string>,
    countsForPity: { ...draft.countsForPity },
    pityEvery: toNumber(draft.pityEvery),
    sacrificeWeights: Object.fromEntries(
      sacrificeCounts().map((count) => [count, (draft.steps[count] ?? []).map(toNumber)]),
    ),
  };
}

function percentText(value: number): string {
  return `${String(value).replace(".", ",")} %`;
}

function SectionTitle({ children }: { children: ReactNode }) {
  return <h3 className="font-display text-base font-bold text-wiki-header-fg">{children}</h3>;
}

/** Pesos de una tabla: un campo por rango con su porcentaje debajo. */
function TableFields({
  values,
  label,
  onChange,
}: {
  values: Record<Rank, string>;
  label: string;
  onChange: (rank: Rank, value: string) => void;
}) {
  const weights = RANKS.map((rank) => toNumber(values[rank]));
  const shares = percents(
    weights.map((weight) => (Number.isFinite(weight) && weight > 0 ? weight : 0)),
  );
  const isValid = isValidTable(draftTable(values));
  return (
    <>
      <div className="grid grid-cols-4 gap-2 sm:grid-cols-8">
        {RANKS.map((rank, index) => {
          const weight = weights[index] ?? 0;
          const isBad = !Number.isFinite(weight) || weight < 0;
          return (
            <label key={rank} className="flex min-w-0 flex-col items-center gap-1">
              <RankBadge rank={rank} size="sm" />
              <input
                type="text"
                inputMode="decimal"
                value={values[rank]}
                placeholder="0"
                aria-label={words.odds.weight(`${label}, rango ${rank}`)}
                aria-invalid={isBad}
                onChange={(event) => onChange(rank, event.target.value)}
                className={`${FIELD} w-full text-center tabular-nums ${isBad ? "border-wiki-danger" : "border-wiki-border"}`}
              />
              <span
                className={`text-xs tabular-nums ${weight > 0 ? "text-wiki-text" : "text-wiki-muted"}`}
              >
                {percentText(shares[index] ?? 0)}
              </span>
            </label>
          );
        })}
      </div>
      {isValid ? null : <p className="text-sm text-wiki-danger">{words.odds.invalidTable}</p>}
    </>
  );
}

/** Editor de probabilidades: tablas Normal, Pity y Extra, cada cuántas tiradas toca la Pity y la Forja. */
export function OddsSheet({ odds, isCustom, onSave, onRestoreDefault, onClose }: Props) {
  const [draft, setDraft] = useState<Draft>(() => toDraft(odds));
  const [message, setMessage] = useState<string | null>(null);
  const [confirmingRestore, setConfirmingRestore] = useState(false);

  const result = fromDraft(draft);
  const isValid =
    (Object.keys(result.tables) as TableId[]).every((id) => isValidTable(result.tables[id])) &&
    isValidPityEvery(result.pityEvery) &&
    sacrificeCounts().every((count) => isValidSteps(result.sacrificeWeights[count] ?? []));
  const isDirty = JSON.stringify(draft) !== JSON.stringify(toDraft(odds));

  const update = (change: (current: Draft) => Draft) => {
    setMessage(null);
    setDraft(change);
  };
  const setWeight = (id: TableId) => (rank: Rank, value: string) =>
    update((current) => ({
      ...current,
      tables: { ...current.tables, [id]: { ...current.tables[id], [rank]: value } },
    }));

  const save = () => {
    if (!isValid) return;
    onSave(result);
    setDraft(toDraft(result));
    setMessage(words.odds.saved);
  };

  const pityEveryOk = isValidPityEvery(result.pityEvery);
  let status = message;
  if (status === null && isDirty) status = isValid ? words.odds.unsaved : words.odds.invalid;

  return (
    <Sheet
      title={words.odds.title}
      onClose={onClose}
      footer={
        confirmingRestore ? (
          <div className="flex flex-col gap-2">
            <p className="text-sm">{words.odds.restoreQuestion}</p>
            <div className="flex gap-2">
              <button
                type="button"
                className={`${SMALL_BUTTON} flex-1`}
                onClick={() => setConfirmingRestore(false)}
              >
                {words.cancel}
              </button>
              <button
                type="button"
                className="btn btn-danger flex-1"
                onClick={() => {
                  onRestoreDefault();
                  setDraft(toDraft(DEFAULT_ODDS));
                  setConfirmingRestore(false);
                  setMessage(null);
                }}
              >
                {words.odds.restoreConfirm}
              </button>
            </div>
          </div>
        ) : (
          <div className="flex flex-col gap-2">
            {status ? (
              <p
                role="status"
                className={`text-sm ${isDirty && !isValid ? "text-wiki-danger" : message ? "text-wiki-accent" : "text-wiki-muted"}`}
              >
                {status}
              </p>
            ) : null}
            <div className="flex gap-2">
              {isCustom ? (
                <button
                  type="button"
                  className={DANGER_OUTLINE}
                  onClick={() => setConfirmingRestore(true)}
                >
                  <ArrowCounterClockwiseIcon size={14} aria-hidden />
                  {words.odds.restore}
                </button>
              ) : null}
              <button
                type="button"
                className={`${PRIMARY} flex-1`}
                disabled={!isValid || !isDirty}
                onClick={save}
              >
                <FloppyDiskIcon size={16} aria-hidden />
                {words.odds.save}
              </button>
            </div>
          </div>
        )
      }
    >
      <div className="flex flex-col gap-6 pb-2">
        <p className="text-sm text-wiki-muted">{words.odds.intro}</p>

        <section className="flex flex-col gap-3">
          <SectionTitle>{words.odds.normal}</SectionTitle>
          <TableFields
            values={draft.tables.normal}
            label={words.odds.normal}
            onChange={setWeight("normal")}
          />
        </section>

        <section className="flex flex-col gap-3">
          <SectionTitle>{words.odds.pity}</SectionTitle>
          <label className="flex flex-wrap items-center gap-2 text-sm">
            {words.odds.pityEvery}
            <input
              type="text"
              inputMode="numeric"
              value={draft.pityEvery}
              aria-invalid={!pityEveryOk}
              onChange={(event) =>
                update((current) => ({ ...current, pityEvery: event.target.value }))
              }
              className={`${FIELD} w-16 text-center tabular-nums ${pityEveryOk ? "border-wiki-border" : "border-wiki-danger"}`}
            />
            {words.odds.pityEveryUnit}
          </label>
          {pityEveryOk ? null : (
            <p className="text-sm text-wiki-danger">
              {words.odds.invalidPityEvery(PITY_EVERY_MIN, PITY_EVERY_MAX)}
            </p>
          )}
          <TableFields
            values={draft.tables.pity}
            label={words.odds.pity}
            onChange={setWeight("pity")}
          />
        </section>

        <section className="flex flex-col gap-3">
          <SectionTitle>{words.odds.forge}</SectionTitle>
          <p className="text-sm text-wiki-muted">{words.odds.forgeIntro}</p>
          {sacrificeCounts().map((count) => {
            const texts = draft.steps[count] ?? [];
            const weights = texts.map(toNumber);
            const shares = percents(
              weights.map((weight) => (Number.isFinite(weight) && weight > 0 ? weight : 0)),
            );
            const isOk = isValidSteps(weights);
            return (
              <div key={count} className="flex flex-col gap-2">
                <span className="text-sm font-semibold">{words.odds.forgeCount(count)}</span>
                <div className="grid grid-cols-3 gap-2">
                  {texts.map((text, step) => {
                    const weight = weights[step] ?? 0;
                    const isBad = !Number.isFinite(weight) || weight < 0;
                    return (
                      <label key={step} className="flex min-w-0 flex-col items-center gap-1">
                        <span className="text-xs text-wiki-muted">
                          {words.odds.forgeStep(step)}
                        </span>
                        <input
                          type="text"
                          inputMode="decimal"
                          value={text}
                          placeholder="0"
                          aria-label={words.odds.weight(
                            `${words.odds.forgeCount(count)}, ${words.odds.forgeStep(step)}`,
                          )}
                          aria-invalid={isBad}
                          onChange={(event) =>
                            update((current) => ({
                              ...current,
                              steps: {
                                ...current.steps,
                                [count]: (current.steps[count] ?? []).map((value, i) =>
                                  i === step ? event.target.value : value,
                                ),
                              },
                            }))
                          }
                          className={`${FIELD} w-full text-center tabular-nums ${isBad ? "border-wiki-danger" : "border-wiki-border"}`}
                        />
                        <span className="text-xs tabular-nums">
                          {percentText(shares[step] ?? 0)}
                        </span>
                      </label>
                    );
                  })}
                </div>
                {isOk ? null : (
                  <p className="text-sm text-wiki-danger">{words.odds.invalidTable}</p>
                )}
              </div>
            );
          })}
        </section>
      </div>
    </Sheet>
  );
}
