import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, test, vi } from "vitest";
import { es } from "@/i18n/es";
import type { SheetAbility } from "@/lib/sheets/abilities";
import { defaultEffectRecipe } from "@/lib/sheets/effects-recipe";
import { AbilityEffects } from "./ability-effects";

vi.mock("@/server/actions/effects", () => ({}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: () => {}, push: () => {} }) }));

const ability = (extra: Partial<SheetAbility> = {}): SheetAbility => ({
  id: "a",
  name: "Escudo mágico",
  category: null,
  level: null,
  rangeText: null,
  description: "",
  pageId: null,
  costs: [],
  usesMax: null,
  usesCurrent: null,
  recovery: "manual",
  isActive: true,
  starred: false,
  isHidden: false,
  notify: "all",
  useName: null,
  useKind: "rounds",
  useRounds: 2,
  useMode: "renew",
  catalogAbilityId: null,
  position: "a0",
  passiveLines: [],
  useLines: [],
  ...extra,
});

const render = (extra: Partial<SheetAbility> = {}, canEdit = true) =>
  renderToStaticMarkup(
    <AbilityEffects
      worldSlug="eldoria"
      ability={ability(extra)}
      targets={[{ key: "fuerza", label: "Fuerza", kind: "number" }]}
      recipe={defaultEffectRecipe()}
      canEdit={canEdit}
      isGm={false}
      change={() => {}}
    />,
  );

describe("AbilityEffects", () => {
  test("el modo por defecto es Renovar y cada modo explica en una línea qué hace", () => {
    const html = render();
    expect(html).toContain(es.abilities.effects.modes.renew.label);
    expect(html).toMatch(/<option value="renew"[^>]*selected/);
    for (const mode of ["renew", "stack", "accumulate"] as const) {
      expect(html).toContain(es.abilities.effects.modes[mode].label);
    }
    // La explicación del modo elegido se muestra debajo
    expect(html).toContain(es.abilities.effects.modes.renew.hint);
    expect(render({ useMode: "stack" })).toContain(es.abilities.effects.modes.stack.hint);
    expect(render({ useMode: "accumulate" })).toContain(es.abilities.effects.modes.accumulate.hint);
  });

  test("tiene el interruptor Activa, los efectos pasivos y los de «Al usar»", () => {
    const html = render();
    expect(html).toContain(es.abilities.effects.active);
    expect(html).toContain(es.abilities.effects.passiveTitle);
    expect(html).toContain(es.abilities.effects.onUseTitle);
  });

  test("las rondas solo se piden si dura rondas, y quien no edita no ve nada que cambiar", () => {
    expect(render({ useKind: "rest", useRounds: null })).not.toContain(es.abilities.effects.rounds);
    expect(render({ useKind: "rounds" })).toContain(es.abilities.effects.rounds);
    expect(render({}, false)).not.toContain("<select");
  });
});
