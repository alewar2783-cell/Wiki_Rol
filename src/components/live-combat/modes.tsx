import Link from "next/link";
import { esLiveCombat } from "@/i18n/live-combat";

const t = esLiveCombat.modes;

/** Las dos mitades de la misma herramienta: la pelea de la partida, y probar peleas sin tocar nada. Solo del GM. */
export function CombatModes({ worldSlug, now }: { worldSlug: string; now: "fight" | "try" }) {
  const root = `/w/${worldSlug}`;
  return (
    <nav aria-label={t.label} className="flex flex-wrap gap-1">
      {(
        [
          ["fight", `${root}/combate`],
          ["try", `${root}/simulador`],
        ] as const
      ).map(([key, href]) => (
        <Link
          key={key}
          href={href}
          aria-current={now === key ? "page" : undefined}
          className={`rounded-wiki inline-flex min-h-11 items-center border px-3.5 text-sm ${
            now === key
              ? "border-wiki-accent text-wiki-text font-semibold"
              : "border-wiki-border text-wiki-muted hover:text-wiki-text"
          }`}
        >
          {t[key]}
        </Link>
      ))}
    </nav>
  );
}
