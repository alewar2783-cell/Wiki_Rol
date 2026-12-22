import { es } from "@/i18n/es";
import { type SheetItem, typeLabels } from "@/lib/sheets/inventory";

/** En el celular la tabla no entra: los usos, el tipo y la rareza van debajo del nombre. */
export function ItemFacts({
  item,
  graded,
  className = "",
}: {
  item: Pick<SheetItem, "uses" | "types" | "rarity" | "grade">;
  graded: readonly string[] | undefined;
  className?: string;
}) {
  const facts = [...typeLabels(item, graded), ...(item.rarity ? [item.rarity] : [])];
  if (item.uses === null && facts.length === 0) return null;
  return (
    <span className={`text-wiki-muted block text-xs ${className}`}>
      {item.uses !== null && (
        <b className="text-wiki-soft font-semibold tabular-nums">
          {es.inventory.usesLeft(item.uses)}
        </b>
      )}
      {item.uses !== null && facts.length > 0 && " · "}
      {facts.join(" · ")}
    </span>
  );
}
