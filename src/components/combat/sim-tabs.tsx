import { BookBookmarkIcon } from "@/components/icons/book-bookmark";
import { ChartBarHorizontalIcon } from "@/components/icons/chart-bar-horizontal";
import { SwordIcon } from "@/components/icons/sword";
import { UsersThreeIcon } from "@/components/icons/users-three";
import { esCombat } from "@/i18n/combat";

export type SimTab = "setup" | "fight" | "compare" | "saved";

const TABS = [
  ["setup", UsersThreeIcon],
  ["fight", SwordIcon],
  ["compare", ChartBarHorizontalIcon],
  ["saved", BookBookmarkIcon],
] as const;

export function SimTabs({ tab, onSelect }: { tab: SimTab; onSelect: (tab: SimTab) => void }) {
  const t = esCombat.tabs;
  return (
    <div role="group" aria-label={t.label} className="flex flex-wrap gap-1">
      {TABS.map(([key, Icon]) => (
        <button
          key={key}
          type="button"
          aria-pressed={tab === key}
          onClick={() => onSelect(key)}
          className={`rounded-wiki inline-flex min-h-11 items-center gap-1.5 border px-3 text-sm md:min-h-8 ${
            tab === key
              ? "border-wiki-accent text-wiki-text font-semibold"
              : "border-wiki-border text-wiki-muted hover:text-wiki-text"
          }`}
        >
          <Icon size={16} aria-hidden />
          {t[key]}
        </button>
      ))}
    </div>
  );
}
