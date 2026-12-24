import { LockSimpleIcon } from "@/components/icons/lock-simple";
import type { RolledTerm } from "@/engines/dice/roll";
import { es } from "@/i18n/es";
import type { RollEntry } from "@/lib/dice/log";
import { UseEntry } from "./use-entry";

// Una tirada del registro (mockup v3): retrato o inicial, título, quién y con qué fórmula, y el resultado grande. Al tocarla se
// abre su desglose. Las secretas, que solo le llegan enteras al GM, van con la trama de lo oculto.

const face =
  "bg-wiki-selected text-wiki-text grid size-6 shrink-0 place-items-center rounded-full bg-cover bg-center text-[11px] font-bold uppercase";
const row =
  "flex min-h-9 items-center gap-2 rounded-[var(--wiki-radius)] p-1.5 text-[12.5px] leading-snug max-md:min-h-11";
const HATCH =
  "border border-dashed border-wiki-gm-line bg-[repeating-linear-gradient(135deg,color-mix(in_srgb,var(--vis-gm)_10%,transparent)_0_6px,transparent_6px_12px)]";

export function RollItem({
  entry,
  portraitUrl,
}: {
  entry: RollEntry;
  portraitUrl?: string | undefined;
}) {
  if (entry.kind === "use") return <UseEntry entry={entry} />;
  const time = new Date(entry.createdAt).toLocaleTimeString("es", {
    hour: "2-digit",
    minute: "2-digit",
  });
  if (entry.secret) {
    return (
      <li className={`${row} text-wiki-muted`}>
        <span className={face}>
          <LockSimpleIcon size={13} aria-hidden />
        </span>
        <span className="min-w-0 flex-1">{es.dice.secretRoll}</span>
        <span className="text-xs">{time}</span>
      </li>
    );
  }
  const who = entry.who.gm
    ? es.dice.gm
    : entry.who.character
      ? `${entry.who.character} (${entry.who.player})`
      : entry.who.player;
  const badge =
    entry.visibility === "gm"
      ? es.dice.secretBadge
      : entry.visibility === "private"
        ? es.dice.privateBadge
        : null;
  // Llegó después: el registro la muestra en su lugar, así que dice también el día
  const offline =
    entry.offline &&
    `${es.dice.offlineBadge}, ${new Date(entry.createdAt).toLocaleDateString("es", { day: "numeric", month: "numeric" })} ${time}`;
  return (
    <li
      className={`rounded-[var(--wiki-radius)] ${entry.visibility === "gm" ? HATCH : "border border-transparent"}`}
    >
      <details>
        <summary className={`${row} hover:bg-wiki-hover cursor-pointer list-none`}>
          <span
            aria-hidden
            className={face}
            style={portraitUrl ? { backgroundImage: `url("${portraitUrl}")` } : undefined}
          >
            {portraitUrl
              ? null
              : (entry.who.gm ? es.dice.gm : (entry.who.character ?? entry.who.player)).slice(0, 1)}
          </span>
          <span className="min-w-0 flex-1">
            <span className="line-clamp-2 break-words">{entry.label || es.dice.loose}</span>
            <span className="text-wiki-muted block text-[11px] break-words">
              <span>{who}</span>, <span>{entry.expression}</span>
              {badge && <span> · {badge}</span>}
              {offline && <span className="text-wiki-warning"> · {offline}</span>}
            </span>
          </span>
          <strong className="text-[15px] font-extrabold tabular-nums">
            {entry.result ? entry.result.total : "—"}
          </strong>
        </summary>
        <div className="text-wiki-muted pr-2 pb-2 pl-[2.375rem] text-xs">
          <span className="block">{time}</span>
          {entry.result ? (
            <Breakdown terms={entry.result.terms} />
          ) : (
            <span>{es.dice.invalidRoll}</span>
          )}
          {entry.originalFormula && entry.originalFormula !== entry.expression && (
            <code className="block break-words">{`${entry.originalFormula} → ${entry.expression}`}</code>
          )}
          {entry.modifiers.length > 0 && (
            <span className="block">{entry.modifiers.join(" · ")}</span>
          )}
        </div>
      </details>
    </li>
  );
}

/** El desglose por dado: "4d6kh3 [6, 5, ~~2~~, 4] = 15", con los descartados tachados (DICE-02). */
export function Breakdown({ terms }: { terms: RolledTerm[] }) {
  return (
    <span className="text-wiki-muted min-w-0 text-xs break-words">
      {terms.map((term, index) => (
        <span key={index}>
          {index > 0 && " · "}
          {term.notation} [
          <DiceFaces term={term} />] = {term.subtotal}
        </span>
      ))}
    </span>
  );
}

/** Lo que salió en cada dado; los descartados, tachados. */
export function DiceFaces({ term }: { term: RolledTerm }) {
  return term.dice.map((die, position) => (
    <span key={position}>
      {position > 0 && ", "}
      {die.kept ? die.value : <s aria-label={`${die.value} (descartado)`}>{die.value}</s>}
    </span>
  ));
}
