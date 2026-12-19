"use client";

import { useRouter } from "@/components/panels/panel-context";
import { RecipeEditor } from "@/components/effects/recipe-editor";
import { es } from "@/i18n/es";
import type { EffectRecipe } from "@/lib/sheets/effects-recipe";
import { setSheetRecipe } from "@/server/actions/effects";

/** «Receta de esta ficha»: quien la juega (o el GM) puede darle su propia receta o volver a la del mundo. */
export function SheetRecipe({
  worldSlug,
  sheetId,
  recipe,
  own,
}: {
  worldSlug: string;
  sheetId: string;
  recipe: EffectRecipe;
  /** La ficha ya tiene su propia receta. */
  own: boolean;
}) {
  const router = useRouter();
  const t = es.effects.recipe;
  return (
    <details className="border-wiki-border bg-wiki-canvas rounded-wiki border p-3">
      <summary className="cursor-pointer text-sm font-semibold">
        {t.sheetTitle}
        {own && <span className="text-wiki-muted font-normal"> · {t.ownMark}</span>}
      </summary>
      <div className="pt-2">
        <RecipeEditor
          recipe={recipe}
          scope="sheet"
          onSave={async (next) => {
            const outcome = await setSheetRecipe({ worldSlug, sheetId, recipe: next });
            if (outcome.ok) router.refresh();
            return outcome;
          }}
          {...(own
            ? {
                onReset: async () => {
                  const outcome = await setSheetRecipe({ worldSlug, sheetId, recipe: null });
                  if (outcome.ok) router.refresh();
                  return outcome;
                },
              }
            : {})}
        />
      </div>
    </details>
  );
}
