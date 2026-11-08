"use client";

import type { ThemeGroup } from "@/lib/theme/schema";
import { es } from "@/i18n/es";

/** Cómo se muestra la herencia en la pestaña de una campaña. En la del mundo no hay (null). */
export type Inheritance = {
  isInherited: (group: ThemeGroup, key: string) => boolean;
  onInherit: (group: ThemeGroup, key: string) => void;
} | null;

/** «heredado del mundo» o «cambiado» (con «Volver a heredar») junto a un control. */
export function InheritMark({
  inheritance,
  group,
  field,
}: {
  inheritance: Inheritance;
  group: ThemeGroup;
  field: string;
}) {
  if (!inheritance) return null;
  if (inheritance.isInherited(group, field)) {
    return <span className="text-wiki-muted text-xs">{es.theme.inherited}</span>;
  }
  return (
    <span className="flex items-center gap-1 text-xs">
      <span className="text-wiki-accent">{es.theme.changed}</span>
      <button
        type="button"
        onClick={() => inheritance.onInherit(group, field)}
        className="text-wiki-link hover:underline"
      >
        {es.theme.inheritAgain}
      </button>
    </span>
  );
}
