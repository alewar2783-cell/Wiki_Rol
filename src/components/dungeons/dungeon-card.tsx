import Link from "next/link";
import type { DungeonPlan } from "@/lib/dungeons/plan";

/** Una tarjeta de la lista de mazmorras: el plano en miniatura, el nombre y una línea. Solo dibuja. */
export function DungeonCard({
  name,
  note,
  href,
  plan,
  label,
}: {
  name: string;
  note: string;
  href: string;
  /** Null: sin pisos, o no se pudo leer. */
  plan: DungeonPlan | null;
  label?: string;
}) {
  return (
    <Link
      href={href}
      aria-label={label}
      className="border-wiki-glass-line bg-wiki-glass hover:border-wiki-glass-line-strong flex h-full flex-col overflow-hidden rounded-[var(--wiki-radius-panel)] border"
    >
      <span aria-hidden className="bg-wiki-control block aspect-[2/1] p-2.5 sm:aspect-[4/3]">
        {plan && <PlanDrawing plan={plan} />}
      </span>
      <span className="block px-3 pt-2.5 pb-3">
        <span className="block font-bold break-words">{name}</span>
        <span className="text-wiki-muted block text-[12.5px]">{note}</span>
      </span>
    </Link>
  );
}

function PlanDrawing({ plan }: { plan: DungeonPlan }) {
  return (
    <svg viewBox={`0 0 ${plan.cols} ${plan.rows}`} className="size-full">
      {plan.shapes.map(({ state, ...rect }) => (
        <rect
          key={`${rect.x}-${rect.y}`}
          x={rect.x}
          y={rect.y}
          width={rect.w}
          height={rect.h}
          vectorEffect="non-scaling-stroke"
          strokeWidth={1}
          className={
            state === "solid"
              ? "fill-wiki-text/20 stroke-wiki-text/45"
              : "stroke-wiki-gm-line fill-none [stroke-dasharray:3_3]"
          }
        />
      ))}
    </svg>
  );
}
