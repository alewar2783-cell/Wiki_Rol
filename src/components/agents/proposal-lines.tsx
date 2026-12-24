import { esProposals as t } from "@/i18n/proposals";
import type { ReviewLine } from "@/lib/agents/proposals";

/** Los cambios de una propuesta, con el antes y el después enteros. `choose`: con una casilla para cada uno. */
export function ProposalLines({
  lines,
  choose = false,
}: {
  lines: ReviewLine[];
  choose?: boolean;
}) {
  const sides = choose ? t.sides : t.doneSides;
  return (
    <ul className="divide-wiki-border divide-y">
      {lines.map((line) => (
        <li key={line.pick} className="py-2">
          <label className="flex items-start gap-2">
            {choose && (
              <input
                type="checkbox"
                name="pick"
                value={line.pick}
                defaultChecked={!line.blocked && !line.risky}
                disabled={!!line.blocked}
                className="mt-0.5 size-5 shrink-0"
              />
            )}
            <span className="min-w-0 flex-1">
              <span className="block font-medium break-words">{line.name}</span>
              {line.before !== null && <Side label={sides.before} text={line.before} />}
              {line.after !== null &&
                (line.after === "" ? (
                  <strong className="text-wiki-danger block">{t.removed}</strong>
                ) : (
                  <Side label={sides.after} text={line.after} />
                ))}
              {line.details.map((detail) => (
                <span key={detail} className="block break-words whitespace-pre-wrap">
                  {detail}
                </span>
              ))}
              {[...line.notes, line.blocked].map(
                (note) =>
                  note && (
                    <span key={note} className="text-wiki-warning block text-xs">
                      {note}
                    </span>
                  ),
              )}
            </span>
          </label>
        </li>
      ))}
    </ul>
  );
}

const Side = ({ label, text }: { label: string; text: string }) => (
  <span className="block break-words whitespace-pre-wrap">
    <span className="text-wiki-muted text-xs">{label}: </span>
    {text}
  </span>
);
