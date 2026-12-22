import type { Rank } from "@/lib/roulette";

type Props = { rank: Rank; size?: "sm" | "md" | "lg" };

const SIZES = {
  sm: "h-6 min-w-6 px-1 text-xs",
  md: "h-8 min-w-8 px-1.5 text-sm",
  lg: "h-14 min-w-14 px-2 text-2xl",
} as const;

/** Sello con la letra del rango, en su color. */
export function RankBadge({ rank, size = "md" }: Props) {
  return (
    <span
      data-rank={rank}
      className={`rank-fill inline-flex shrink-0 items-center justify-center rounded-wiki font-display font-black ${SIZES[size]}`}
    >
      {rank}
    </span>
  );
}
