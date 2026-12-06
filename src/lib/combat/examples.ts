import type { AbilityCombat } from "@/engines/combat/ability";

// Habilidades de ejemplo para copiar al armado de una pelea.

export const EXAMPLE_ABILITIES: {
  name: string;
  description: string;
  manaCost: number;
  combat: AbilityCombat;
}[] = [
  {
    name: "Batido de velocidad",
    description: "Un empujón de energía: sube la V un 25 % durante 2 turnos.",
    manaCost: 15,
    combat: {
      type: "buff",
      target: "ally",
      concentration: null,
      modifiers: [{ stat: "v", op: "percent", value: "25", appliesTo: "roll", turns: 2 }],
    },
  },
  {
    name: "Disparo certero",
    description:
      "Un disparo a distancia con más daño. Si acierta, puede herir una pierna, un brazo o el torso; y la herida puede empeorar.",
    manaCost: 0,
    combat: {
      type: "attack",
      target: "enemy",
      attack: "ranged",
      damageMult: "1.5",
      critBonus: 15,
      concentration: { chance: 55 },
      onHit: [
        {
          chance: 50,
          pick: "attacker",
          options: [
            {
              label: "Pierna",
              modifiers: [{ stat: "v", op: "flat", value: "-4", appliesTo: "both", turns: null }],
              damagePerTurn: null,
              then: [
                {
                  chance: 10,
                  pick: "random",
                  options: [
                    {
                      label: "Quebrado",
                      modifiers: [
                        { stat: "v", op: "percent", value: "-25", appliesTo: "both", turns: null },
                      ],
                      damagePerTurn: null,
                      then: [],
                    },
                  ],
                },
              ],
            },
            {
              label: "Brazo",
              modifiers: [{ stat: "dmg", op: "flat", value: "-4", appliesTo: "both", turns: null }],
              damagePerTurn: null,
              then: [
                {
                  chance: 10,
                  pick: "random",
                  options: [
                    {
                      label: "Quebrado",
                      modifiers: [
                        {
                          stat: "dmg",
                          op: "percent",
                          value: "-25",
                          appliesTo: "both",
                          turns: null,
                        },
                      ],
                      damagePerTurn: null,
                      then: [],
                    },
                  ],
                },
              ],
            },
            {
              label: "Torso",
              modifiers: [],
              damagePerTurn: "3",
              then: [
                {
                  chance: 10,
                  pick: "random",
                  options: [{ label: "Quebrado", modifiers: [], damagePerTurn: "6", then: [] }],
                },
              ],
            },
          ],
        },
      ],
    },
  },
];
