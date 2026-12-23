import { esCombat } from "@/i18n/combat";
import { averages, type Tally } from "@/lib/combat/compare";
import { effectNumberText } from "@/lib/sheets/effects";
import { panelClass } from "./sim-ui";

type Row = { label: string; a: number; b: number; max: number; unit?: string };

const oneDecimal = (value: number) => effectNumberText(Math.round(value * 10) / 10);

/** Los promedios de A y B, uno debajo del otro, con una barra para verlos de un vistazo. */
export function CompareResults({
  tallies,
  sideNames,
  seed,
}: {
  tallies: [Tally, Tally];
  /** Los nombres de los bandos de A y de B. */
  sideNames: [string[], string[]];
  seed: number;
}) {
  const t = esCombat.compare;
  const [a, b] = [averages(tallies[0]), averages(tallies[1])];
  const sides = Array.from({ length: Math.max(sideNames[0].length, sideNames[1].length) }, (_, i) =>
    t.sides(sideNames[0][i] ?? sideNames[1][i] ?? "", sideNames[1][i] ?? sideNames[0][i] ?? ""),
  );
  const pair = (label: string, x = 0, y = 0, max = Math.max(x, y), unit = ""): Row => ({
    label,
    a: x,
    b: y,
    max,
    unit,
  });
  const rows: Row[] = [
    ...sides.map((s, i) => pair(t.wins(s), a.winPct[i], b.winPct[i], 100, " %")),
    pair(t.noWinner, a.noWinnerPct, b.noWinnerPct, 100, " %"),
    pair(t.rounds, a.rounds, b.rounds),
    ...sides.map((s, i) => pair(t.damage(s), a.damage[i], b.damage[i])),
    ...sides.map((s, i) => pair(t.mana(s), a.mana[i], b.mana[i])),
  ];
  return (
    <section className={panelClass}>
      <h3 className="text-sm font-semibold">{t.resultTitle(tallies[0].runs, seed)}</h3>
      <dl className="flex flex-col gap-3">
        {rows.map((row, i) => (
          <div key={i} className="flex flex-col gap-1">
            <dt className="text-wiki-muted text-xs">{row.label}</dt>
            {(["A", "B"] as const).map((letter) => {
              const value = letter === "A" ? row.a : row.b;
              return (
                <dd key={letter} className="flex items-center gap-2 text-sm">
                  <span className="w-4">{letter}</span>
                  <span aria-hidden className="border-wiki-border h-2 flex-1 rounded-full border">
                    <span
                      className={`block h-full rounded-full ${letter === "A" ? "bg-wiki-accent" : "bg-wiki-muted"}`}
                      style={{ width: `${row.max ? (value / row.max) * 100 : 0}%` }}
                    />
                  </span>
                  <b className="w-16 text-right tabular-nums">
                    {oneDecimal(value)}
                    {row.unit}
                  </b>
                </dd>
              );
            })}
          </div>
        ))}
      </dl>
    </section>
  );
}
