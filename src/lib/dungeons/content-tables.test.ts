import { describe, expect, it } from "vitest";
import {
  BOSS_MINIONS,
  BOSSES,
  DANGER_WEIGHTS,
  DETAILS,
  ENEMIES,
  HEIGHTS,
  LIGHT_DESCRIPTIONS,
  LIGHT_SENSES,
  LIGHT_WEIGHTS,
  LOOT_BOSS,
  LOOT_GENERIC,
  LOOT_TREASURE,
  MINIONS,
  NOTES,
  NPCS,
  OBJECTS_CHAMBER,
  OBJECTS_REST,
  OPENINGS,
  PUZZLES,
  READ_SEEN,
  TRAPS,
  type Phrase,
  type PinEntry,
} from "./content-tables";
import { MAX_PIN_LABEL, MAX_PIN_NOTES, MAX_PIN_QUANTITY } from "./limits";
import { LIGHTS, ROOM_TYPES } from "./types";

const sentenceOk = (text: string) => /^[A-ZÁÉÍÓÚÑ¡¿«]/.test(text) && /[.!?»]$/.test(text);

function expectPhrases(name: string, phrases: readonly Phrase[], withTam = false) {
  expect(phrases.length, `${name}: pocas variantes`).toBeGreaterThanOrEqual(6);
  const texts = phrases.map((p) => p.text);
  expect(new Set(texts).size, `${name}: repetidas`).toBe(texts.length);
  for (const phrase of phrases) {
    expect(sentenceOk(phrase.text), `${name}: «${phrase.text}»`).toBe(true);
    expect(phrase.text.length).toBeLessThanOrEqual(300);
    expect(phrase.text, name).not.toMatch(/ {2}/);
    const braces = phrase.text.match(/\{[^}]*\}/g) ?? [];
    if (withTam) {
      expect(braces, `${name}: «${phrase.text}»`).toEqual(["{tam}"]);
      expect(["m", "f"], name).toContain(phrase.gender);
    } else {
      expect(braces, name).toEqual([]);
    }
  }
  // en una sala de 1 × 1 tiene que quedar con qué armar la frase
  // ... y con cualquier luz (cada frase puede limitarse a algunas luces)
  for (const light of LIGHTS) {
    const forOneCell = phrases.filter(
      (p) =>
        (p.minArea ?? 0) <= 1 &&
        (p.maxArea ?? Infinity) >= 1 &&
        (p.light ?? LIGHTS).includes(light),
    );
    expect(
      forOneCell.length,
      `${name}: sin variantes para 1 casilla con luz ${light}`,
    ).toBeGreaterThanOrEqual(4);
  }
}

function expectPins(name: string, entries: readonly PinEntry[]) {
  expect(entries.length, `${name}: pocas variantes`).toBeGreaterThanOrEqual(6);
  const labels = entries.map(([label]) => label);
  expect(new Set(labels).size, `${name}: etiquetas repetidas`).toBe(labels.length);
  for (const [label, notes, qMin = 1, qMax = qMin] of entries) {
    expect(label.length, name).toBeGreaterThan(0);
    expect(label.length, name).toBeLessThanOrEqual(MAX_PIN_LABEL);
    expect(label, name).toBe(label.trim());
    expect(notes.length, name).toBeGreaterThan(0);
    expect(notes.length, name).toBeLessThanOrEqual(MAX_PIN_NOTES);
    expect(notes, name).toBe(notes.trim());
    expect(sentenceOk(notes), `${name}: «${notes}»`).toBe(true);
    expect(qMin).toBeGreaterThanOrEqual(1);
    expect(qMax).toBeGreaterThanOrEqual(qMin);
    expect(qMax).toBeLessThanOrEqual(MAX_PIN_QUANTITY);
  }
}

describe("tablas de frases", () => {
  for (const type of ROOM_TYPES) {
    it(`${type}: aperturas, detalles y texto para leer`, () => {
      expectPhrases(`OPENINGS.${type}`, OPENINGS[type], true);
      expectPhrases(`DETAILS.${type}`, DETAILS[type]);
      expectPhrases(`READ_SEEN.${type}`, READ_SEEN[type]);
    });
  }

  for (const light of LIGHTS) {
    it(`${light}: frases de luz`, () => {
      for (const [name, list] of [
        ["LIGHT_DESCRIPTIONS", LIGHT_DESCRIPTIONS[light]],
        ["LIGHT_SENSES", LIGHT_SENSES[light]],
      ] as const) {
        expect(list.length, name).toBeGreaterThanOrEqual(6);
        expect(new Set(list).size, name).toBe(list.length);
        for (const text of list) expect(sentenceOk(text), `${name}: «${text}»`).toBe(true);
      }
    });
  }
});

describe("coherencia con las medidas", () => {
  it("ninguna frase habla de techos bajos o altos: el alto lo sortea el generador (solo el jefe lo tiene alto)", () => {
    const claim = /techo (muy |tan )?(bajo|alto)|techo baja|bóveda baja|bóveda alta/;
    for (const type of ROOM_TYPES) {
      for (const table of [OPENINGS[type], DETAILS[type], READ_SEEN[type]]) {
        for (const phrase of table) {
          if (type === "boss") continue;
          expect(phrase.text, `${type}: «${phrase.text}»`).not.toMatch(claim);
        }
      }
    }
  });
});

describe("luz de las frases", () => {
  const all = ROOM_TYPES.flatMap((type) => [
    ...OPENINGS[type],
    ...DETAILS[type],
    ...READ_SEEN[type],
  ]);

  it("las frases con fuego encendido no salen a oscuras, y las de fuego apagado no salen con luz", () => {
    for (const phrase of all) {
      if (/encendid|parecen arder/.test(phrase.text)) {
        expect(phrase.light, phrase.text).toBeDefined();
        expect(phrase.light, phrase.text).not.toContain("dark");
      }
      if (
        /(antorcha|brasero|lámpara)/.test(phrase.text) &&
        /(apagad|vacío|vacíos|nadie enciende)/.test(phrase.text)
      ) {
        expect(phrase.light, phrase.text).toBeDefined();
        expect(phrase.light, phrase.text).not.toContain("lit");
      }
      if (/telaraña|se ve\b|brillan/.test(phrase.text)) {
        expect(phrase.light, phrase.text).toBeDefined();
        expect(phrase.light, phrase.text).not.toContain("dark");
      }
    }
  });
});

describe("esbirros de cada jefe", () => {
  it("cada lista es de un jefe que existe y tiene pines válidos", () => {
    const bosses = BOSSES.map(([label]) => label);
    for (const [boss, minions] of Object.entries(BOSS_MINIONS)) {
      expect(bosses, boss).toContain(boss);
      expect(minions.length, boss).toBeGreaterThanOrEqual(2);
      expect(new Set(minions.map(([label]) => label)).size, boss).toBe(minions.length);
      for (const [label, notes] of minions) {
        expect(label.length).toBeGreaterThan(0);
        expect(label.length).toBeLessThanOrEqual(MAX_PIN_LABEL);
        expect(sentenceOk(notes), `${boss}: «${notes}»`).toBe(true);
      }
    }
  });

  it("al menos la mayoría de los jefes tienen esbirros propios", () => {
    expect(Object.keys(BOSS_MINIONS).length).toBeGreaterThanOrEqual(6);
  });
});

describe("tablas de pines", () => {
  it("enemigos por peligro, jefes y esbirros", () => {
    for (const tier of ["low", "medium", "high", "deadly"] as const) {
      expectPins(`ENEMIES.${tier}`, ENEMIES[tier]);
    }
    expectPins("BOSSES", BOSSES);
    expectPins("MINIONS", MINIONS);
  });

  it("botín, trampas, acertijos, PNJ, objetos y notas", () => {
    expectPins("LOOT_TREASURE", LOOT_TREASURE);
    expectPins("LOOT_GENERIC", LOOT_GENERIC);
    expectPins("LOOT_BOSS", LOOT_BOSS);
    expectPins("TRAPS", TRAPS);
    expectPins("PUZZLES", PUZZLES);
    expectPins("NPCS", NPCS);
    expectPins("OBJECTS_CHAMBER", OBJECTS_CHAMBER);
    expectPins("OBJECTS_REST", OBJECTS_REST);
    expectPins("NOTES", NOTES);
  });
});

describe("pesos y alturas", () => {
  it("cada tipo de sala tiene pesos de peligro y de luz con algún peso positivo", () => {
    for (const type of ROOM_TYPES) {
      expect(DANGER_WEIGHTS[type].some(([, weight]) => weight > 0)).toBe(true);
      expect(LIGHT_WEIGHTS[type].some(([, weight]) => weight > 0)).toBe(true);
      expect(HEIGHTS[type].length).toBeGreaterThan(0);
    }
  });

  it("la entrada y el descanso son seguros, el jefe es mortal", () => {
    const only = (type: (typeof ROOM_TYPES)[number]) =>
      DANGER_WEIGHTS[type].filter(([, weight]) => weight > 0).map(([danger]) => danger);
    expect(only("entrance")).toEqual(["safe"]);
    expect(only("rest")).toEqual(["safe"]);
    expect(only("boss")).toEqual(["deadly"]);
  });

  it("las alturas son múltiplos de medio metro; el jefe es más alto", () => {
    for (const type of ROOM_TYPES) {
      for (const height of HEIGHTS[type]) expect((height * 2) % 1).toBe(0);
    }
    expect(Math.min(...HEIGHTS.boss)).toBeGreaterThanOrEqual(5);
    expect(Math.max(...HEIGHTS.chamber)).toBeLessThanOrEqual(4);
  });
});
