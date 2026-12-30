import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { type ChestInput, resolveChest } from "@/engines/loot/chest";
import { esLoot } from "@/i18n/loot";
import { chestText } from "@/lib/loot/summary";
import { ChestView } from "./chest-view";

const input = (patch: Partial<ChestInput>): ChestInput => ({
  rolls: {},
  picks: {},
  luck: 0,
  relicUnlocked: false,
  ...patch,
});
const nothing = () => {};
const html = (patch: Partial<ChestInput>, cost: number | null = null) => {
  const one = input(patch);
  return renderToStaticMarkup(
    <ChestView
      party={[{ id: "p1", name: "Bruno", luck: 10 }]}
      settings={{ member: "p1", luck: one.luck, relicUnlocked: false, rollForPlayer: false }}
      rolls={one.rolls}
      chest={resolveChest(one)}
      pickedKinds={one.picks.kinds !== undefined}
      copy="idle"
      onSettings={nothing}
      onOpen={nothing}
      onRoll={nothing}
      onReroll={nothing}
      onKinds={nothing}
      onPick={nothing}
      onCoin={nothing}
      onPoli={nothing}
      cost={cost}
      onCost={nothing}
      onCopy={nothing}
    />,
  );
};

describe("la pantalla del cofre", () => {
  it("abierto sin la suerte del jugador, la pide y no muestra nada más", () => {
    const text = html({ rolls: { value: 10 } });
    expect(text).toContain(esLoot.waitingLuck);
    expect(text).not.toContain(esLoot.copy);
  });

  it("avisa cuando puede ser una Poli y dice qué hace falta en el tercer dado", () => {
    const options = { weaponQuality: "mythic", weaponSpecial: "yes" };
    const picks = { kinds: ["weapon" as const], options };
    expect(html({ picks })).toContain("Posible Poli-Arma");
    expect(html({ picks: { kinds: ["weapon"] } })).not.toContain("Poli");
    const third = { weaponPoli1: 14, weaponPoli2: 15 };
    expect(html({ picks, rolls: third })).toContain("El tercer dado pasa con 17 o más.");
    expect(html({ picks, rolls: { ...third, weaponPoli3: 16 } })).toContain(esLoot.again);
    expect(html({ picks, rolls: { ...third, weaponPoli3: 17 } })).toContain("¡Poli-Arma!");
  });

  it("muestra la suerte que se gasta, y la que se puso a mano", () => {
    const picks = { kinds: ["weapon" as const], options: { weaponQuality: "mythic" } };
    expect(html({ picks, luck: 30 })).toContain("Suerte: 30 → 26");
    expect(html({ picks, luck: 30 })).not.toContain("Volver a lo calculado");
    const edited = html({ picks, luck: 30 }, 1);
    expect(edited).toContain("Suerte: 30 → 29");
    expect(edited).toContain("Volver a lo calculado (4)");
    expect(html({ picks: { kinds: ["object"] } })).toContain(esLoot.noLuckCost);
  });
});

it("el resumen dice cada cosa en una línea y calla lo que no salió", () => {
  const chest = resolveChest(
    input({
      rolls: {
        goldGm: 10,
        goldPlayer: 18,
        weaponQuality: 14,
        weaponSpecial: 1,
        weaponMagic: 18,
        weaponBlessing: 2,
        weaponFits: 1,
        relicOwn: 3,
      },
      picks: { kinds: ["gold", "weapon", "relic"] },
    }),
  );
  expect(chestText(chest, "Bruno", { before: 30, cost: chest.luckCost })).toBe(
    [
      "Cofre de Bruno",
      "- Oro: 600 monedas de plata",
      "- Arma: Legendario · Mágica · Maldita · Para un compañero",
      "- Reliquia: Su reliquia creada",
      "Suerte: 30 → 27",
    ].join("\n"),
  );
  expect(chestText(chest, null, { before: 30, cost: 0 })).not.toContain("Suerte");
});

it("todas las opciones y tiradas tienen su texto", () => {
  const all = resolveChest(
    input({
      picks: {
        kinds: ["gold", "object", "weapon", "armor", "relic"],
        options: { weaponQuality: "mythic", weaponSpecial: "yes" },
      },
    }),
  ).sections.flatMap((one) => one.steps);
  for (const step of all) {
    expect(esLoot.steps[step.id]).toBeTruthy();
    for (const option of step.options) expect(esLoot.options[option]).toBeTruthy();
  }
});
