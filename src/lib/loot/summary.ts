import type { Chest, Section, Step } from "@/engines/loot/chest";
import { esLoot as t } from "@/i18n/loot";

/** Lo que dice un paso en una línea; vacío si no aporta («no es mágica»). */
function stepText({ id, result, again, options }: Step): string {
  if (options.length === 0) return ""; // un dado de Poli: lo que importa es cómo quedó
  if (result === "no" || result === "neutral") return "";
  if (result === null) return `${t.steps[id]}: ${(again ? t.again : t.pending).toLowerCase()}`;
  return result === "yes" ? t.steps[id] : (t.options[result] ?? result);
}

/** Una cosa del cofre en una línea: «Legendario · Especial · Maldita». */
export function sectionText({ kind, steps, poli, gold }: Section): string {
  if (kind === "gold") {
    if (!gold) return t.pending;
    const coin = t.coins[gold.coin] ?? gold.coin;
    return gold.amount === null ? coin : t.coinsAmount(gold.amount, coin);
  }
  const poliTexts =
    poli && poli.status !== "no"
      ? [t.poli(kind, poli.status === "yes"), poli.existed ? stepText(poli.existed) : ""]
      : [];
  return [...steps.map(stepText), ...poliTexts].filter(Boolean).join(" · ");
}

/** El cofre entero, para pegar en una nota. */
export function chestText(
  chest: Chest,
  name: string | null,
  luck: { before: number; cost: number },
): string {
  return [
    t.chestOf(name),
    ...chest.sections.map((one) => `- ${t.kinds[one.kind]}: ${sectionText(one)}`),
    ...(luck.cost > 0 ? [t.luckAfter(luck.before, luck.before - luck.cost)] : []),
  ].join("\n");
}
