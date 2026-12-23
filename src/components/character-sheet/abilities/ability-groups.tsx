"use client";

// STUB A: versión mínima para que las pestañas propias compilen; la reemplaza la del agente A.

import Link from "next/link";
import {
  type AbilitySummary,
  type CostContext,
  groupAbilities,
  type SheetAbility,
} from "@/lib/sheets/abilities";
import { es } from "@/i18n/es";
import type { ImageInfo } from "@/server/queries/assets";
import type { AbilityUse } from "./use-ability";

export type AbilityGroupsProps = {
  sheetId: string;
  sheetHref: string;
  abilities: (AbilitySummary | SheetAbility)[];
  categories: string[];
  root?: string | null;
  query?: string;
  list?: boolean;
  costContext: CostContext;
  use: AbilityUse | null;
  onStar: ((id: string, starred: boolean) => void) | null;
  images: Record<string, ImageInfo>;
};

const path = (category: string) =>
  category
    .split("/")
    .map((part) => part.trim())
    .join(" / ");

export function AbilityGroups({
  sheetHref,
  abilities,
  categories,
  root = null,
  query = "",
}: AbilityGroupsProps) {
  const shown = root
    ? abilities.filter((one) => {
        const own = path(one.category ?? "");
        return own === root || own.startsWith(`${root} / `);
      })
    : abilities;
  return (
    <div className="flex flex-col gap-2">
      {groupAbilities(shown, categories, query).map((group) => (
        <section key={group.category ?? "-"}>
          <h3 className="text-sm font-bold">{group.category ?? es.abilities.noCategory}</h3>
          <ul>
            {group.abilities.map((ability) => (
              <li key={ability.id}>
                <Link
                  href={`${sheetHref}?habilidad=${ability.id}`}
                  scroll={false}
                  className="hover:underline"
                >
                  {ability.name}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
