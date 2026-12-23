import { SparkleIcon } from "@/components/icons/sparkle";
import { poolSummary, type Catalog, type Rank, type SessionState } from "@/lib/roulette";
import { esRoulette } from "@/i18n/roulette";
import { RankBadge } from "./rank-badge";

const words = esRoulette;

type PityProps = {
  pity: number;
  /** Cada cuántas tiradas toca la Pity. */
  every: number;
  /** Rangos que pueden salir en la Pity (para el aviso). */
  specialRanks: readonly Rank[];
};

/** Contador de la tirada Pity: una marca por tirada; la última es la Pity. */
export function PityMeter({ pity, every, specialRanks }: PityProps) {
  const done = Math.min(pity, every - 1);
  const isNext = done >= every - 1;
  const isLong = every > 10;
  const first = specialRanks[0];
  const last = specialRanks[specialRanks.length - 1];
  return (
    <div className="flex flex-col items-center gap-1.5">
      <div
        className={`flex flex-wrap items-center justify-center ${isLong ? "gap-1" : "gap-2"}`}
        role="img"
        aria-label={`${words.pity.label}: ${done} de ${every}`}
      >
        {Array.from({ length: every }, (_, index) => {
          const isSpecial = index === every - 1;
          const isDone = index < done;
          const dot = isLong ? "h-2.5 w-2.5" : "h-3.5 w-3.5";
          return (
            <span
              key={index}
              className={`flex items-center justify-center rounded-full border ${isSpecial ? "h-7 w-7" : dot} ${
                isDone
                  ? "border-wiki-accent bg-wiki-accent"
                  : isSpecial && isNext
                    ? "animate-pulse border-wiki-accent text-wiki-accent"
                    : "border-wiki-border text-wiki-muted"
              }`}
            >
              {isSpecial ? <SparkleIcon size={14} aria-hidden /> : null}
            </span>
          );
        })}
        <span className="pl-1 font-display text-lg font-bold tabular-nums">
          {done}/{every}
        </span>
      </div>
      <p
        className={`text-center text-sm ${isNext ? "font-semibold text-wiki-accent" : "text-wiki-muted"}`}
      >
        {isNext && first && last
          ? words.pity.next(first, last)
          : words.pity.remaining(every - 1 - done)}
      </p>
    </div>
  );
}

/** Cuántas habilidades quedan en la bolsa de cada rango. */
export function PoolSummary({ catalog, session }: { catalog: Catalog; session: SessionState }) {
  return (
    <section>
      <h2 className="mb-2 text-xs font-semibold tracking-wider text-wiki-muted uppercase">
        {words.pool.title}
      </h2>
      <ul className="flex flex-col gap-1.5">
        {poolSummary(catalog, session).map(({ rank, total, available }) => (
          <li key={rank} data-rank={rank} className="flex items-center gap-2.5">
            <RankBadge rank={rank} size="sm" />
            <div className="h-2 flex-1 overflow-hidden rounded-full bg-wiki-canvas">
              <div
                className="rank-fill h-full rounded-full transition-[width] duration-300"
                style={{ width: `${total === 0 ? 0 : (available / total) * 100}%` }}
              />
            </div>
            <span className="w-16 text-right text-sm text-wiki-muted tabular-nums">
              {words.pool.left(available, total)}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
