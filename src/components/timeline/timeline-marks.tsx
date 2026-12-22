import { ClockCounterClockwiseIcon } from "@/components/icons/clock-counter-clockwise";
import { FlagIcon } from "@/components/icons/flag";
import { es } from "@/i18n/es";
import type { PlacedMark } from "@/lib/timeline/draw";
import type { ScopeMark } from "@/lib/timeline/partidas";

/** El alto de una fila de nombres de marcas, en píxeles. */
export const MARK_ROW = 28;

export const markLabel = (mark: ScopeMark) =>
  mark.kind === "start"
    ? es.timeline.scope.startFlag(mark.name)
    : es.timeline.scope.today(mark.name);

export const markColor = (mark: ScopeMark) =>
  mark.kind === "start" ? "var(--wiki-text-muted)" : "var(--wiki-accent)";

/** El nombre de una marca (inicio de campaña o «hoy»), en su fila debajo del eje. */
export function MarkChip({ placed, top }: { placed: PlacedMark; top: number }) {
  const { mark } = placed;
  const Icon = mark.kind === "start" ? FlagIcon : ClockCounterClockwiseIcon;
  const label = markLabel(mark);
  return (
    <span
      data-mark={mark.kind}
      title={label}
      className={`bg-wiki-glass-strong pointer-events-none absolute flex h-6 -translate-x-1/2 items-center gap-1.5 rounded-full border px-2 text-[11px] font-bold whitespace-nowrap ${
        mark.kind === "start"
          ? "border-wiki-glass-line-strong text-wiki-soft"
          : "border-wiki-accent text-wiki-accent"
      }`}
      style={{ left: placed.center, top, maxWidth: placed.size }}
    >
      <Icon size={13} className="shrink-0" />
      <span className="truncate">{label}</span>
    </span>
  );
}
