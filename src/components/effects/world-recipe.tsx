"use client";

import { useRouter } from "@/components/panels/panel-context";
import type { EffectRecipe } from "@/lib/sheets/effects-recipe";
import { setWorldRecipe } from "@/server/actions/effects";
import { RecipeEditor } from "./recipe-editor";

/** En Ajustes (solo el GM): la receta de efectos de todo el mundo. */
export function WorldRecipe({ worldSlug, recipe }: { worldSlug: string; recipe: EffectRecipe }) {
  const router = useRouter();
  return (
    <RecipeEditor
      recipe={recipe}
      scope="world"
      onSave={async (next) => {
        const outcome = await setWorldRecipe({ worldSlug, recipe: next });
        if (outcome.ok) router.refresh();
        return outcome;
      }}
    />
  );
}
