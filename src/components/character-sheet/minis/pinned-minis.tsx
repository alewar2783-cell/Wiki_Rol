import Link from "next/link";
import { es } from "@/i18n/es";
import type { MiniCard } from "@/lib/sheets/minis";
import { sheetPath } from "@/lib/sheet-path";

/** Las mini-fichas con estrella, como tarjetas chicas arriba de la ficha: a un toque de abrirlas. Las despedidas no entran. */
export function PinnedMinis({ worldSlug, cards }: { worldSlug: string; cards: MiniCard[] }) {
  const pinned = cards.filter((card) => card.starred && !card.dismissed);
  if (pinned.length === 0) return null;
  return (
    <section aria-label={es.minis.tab.pinned} data-testid="pinned-minis">
      <ul className="flex flex-wrap gap-2">
        {pinned.map((card) => (
          <li key={card.id}>
            <Link
              href={sheetPath(worldSlug, card.id)}
              className="border-wiki-border bg-wiki-canvas hover:bg-wiki-hover rounded-wiki flex items-center gap-2 border px-2 py-1 text-sm"
            >
              <span className="font-semibold">{card.name}</span>
              {card.primaryResource && (
                <span className="text-wiki-muted text-xs tabular-nums">
                  {card.primaryResource.max === null
                    ? card.primaryResource.current
                    : `${card.primaryResource.current}/${card.primaryResource.max}`}
                </span>
              )}
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
