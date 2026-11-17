import { describe, expect, it } from "vitest";
import { BOSS_MINIONS, MINIONS } from "./content-tables";
import { generateFloor } from "./generator";
import { MAX_PIN_LABEL, MAX_PIN_NOTES, MAX_PINS_PER_ROOM, MAX_ROOM_DIM_TEXT } from "./limits";
import {
  addContentToRooms,
  generateRoomContent,
  METERS_PER_CELL,
  roomContentPayload,
  roomSeed,
} from "./room-content";
import { DANGERS, LIGHTS, PIN_KINDS, ROOM_TYPES, type RoomType } from "./types";

const SIZES: [number, number][] = [
  [1, 1],
  [2, 2],
  [6, 5],
  [1, 12],
];
const SEEDS = 300;
const METERS = /^\d+(,5)? m$/;

/** Corre `check` con cada tipo de sala, cada tamaño y 300 semillas. */
function forEveryCase(
  check: (
    content: ReturnType<typeof generateRoomContent>,
    ctx: { roomType: RoomType; w: number; h: number; seed: number },
  ) => void,
) {
  for (const roomType of ROOM_TYPES) {
    for (const [w, h] of SIZES) {
      for (let seed = 1; seed <= SEEDS; seed++) {
        check(generateRoomContent({ roomType, w, h, seed }), { roomType, w, h, seed });
      }
    }
  }
}

describe("generateRoomContent", () => {
  it("misma entrada, mismo resultado", () => {
    for (const roomType of ROOM_TYPES) {
      const input = { roomType, w: 4, h: 3, seed: 99 };
      expect(generateRoomContent(input)).toEqual(generateRoomContent(input));
    }
  });

  it("semillas distintas dan contenidos distintos", () => {
    const a = generateRoomContent({ roomType: "chamber", w: 4, h: 4, seed: 1 });
    const b = generateRoomContent({ roomType: "chamber", w: 4, h: 4, seed: 2 });
    expect(a).not.toEqual(b);
  });

  it("peligro y luz salen de los valores cerrados de la base", () => {
    forEveryCase(({ danger, light }) => {
      expect(DANGERS).toContain(danger);
      expect(LIGHTS).toContain(light);
    });
  });

  it("las medidas tienen formato «N m» o «N,5 m» y caben en 20 caracteres", () => {
    forEveryCase((content) => {
      for (const text of [content.lengthText, content.widthText, content.heightText]) {
        expect(text).toMatch(METERS);
        expect(text.length).toBeLessThanOrEqual(MAX_ROOM_DIM_TEXT);
      }
    });
  });

  it("largo = lado mayor y ancho = lado menor, a 1,5 m por casilla", () => {
    const content = generateRoomContent({ roomType: "chamber", w: 3, h: 5, seed: 4 });
    expect(METERS_PER_CELL).toBe(1.5);
    expect(content.lengthText).toBe("7,5 m");
    expect(content.widthText).toBe("4,5 m");
    expect(generateRoomContent({ roomType: "corridor", w: 12, h: 1, seed: 4 })).toMatchObject({
      lengthText: "18 m",
      widthText: "1,5 m",
    });
    expect(generateRoomContent({ roomType: "other", w: 2, h: 2, seed: 4 })).toMatchObject({
      lengthText: "3 m",
      widthText: "3 m",
    });
  });

  it("el alto va de 2,5 a 4 m (jefe: de 5 a 8 m)", () => {
    const meters = (text: string) => Number(text.replace(",", ".").replace(" m", ""));
    forEveryCase((content, { roomType }) => {
      const height = meters(content.heightText);
      if (roomType === "boss") {
        expect(height).toBeGreaterThanOrEqual(5);
        expect(height).toBeLessThanOrEqual(8);
      } else {
        expect(height).toBeGreaterThanOrEqual(2.5);
        expect(height).toBeLessThanOrEqual(4);
      }
    });
  });

  it("los textos no están vacíos, caben en 4000 y no dejan marcas sin reemplazar", () => {
    forEveryCase(({ description, readAloud }) => {
      for (const text of [description, readAloud]) {
        expect(text.length).toBeGreaterThan(0);
        expect(text.length).toBeLessThanOrEqual(4000);
        expect(text).not.toMatch(/[{}]/);
        expect(text).not.toMatch(/ {2}|\s[.,;]/);
        expect(text).toBe(text.trim());
        expect(text).toMatch(/^[A-ZÁÉÍÓÚÑ¡¿]/);
        expect(text).toMatch(/[.!?]$/);
      }
    });
  });

  it("la descripción es de 3 frases y el texto para leer de 1 o 2", () => {
    const sentences = (text: string) => text.split(/(?<=[.!?])\s+/).length;
    forEveryCase(({ description, readAloud }) => {
      expect(sentences(description)).toBe(3);
      expect(sentences(readAloud)).toBeGreaterThanOrEqual(1);
      expect(sentences(readAloud)).toBeLessThanOrEqual(2);
    });
  });

  it("los pines son válidos: tipo, cantidad, textos y a lo sumo 40", () => {
    forEveryCase(({ pins }) => {
      expect(pins.length).toBeLessThanOrEqual(MAX_PINS_PER_ROOM);
      for (const pin of pins) {
        expect(PIN_KINDS).toContain(pin.kind);
        expect(pin.kind).not.toBe("stairs");
        expect(Number.isInteger(pin.quantity)).toBe(true);
        expect(pin.quantity).toBeGreaterThanOrEqual(1);
        expect(pin.quantity).toBeLessThanOrEqual(999);
        expect(pin.label.length).toBeGreaterThan(0);
        expect(pin.label.length).toBeLessThanOrEqual(MAX_PIN_LABEL);
        expect(pin.notes.length).toBeLessThanOrEqual(MAX_PIN_NOTES);
      }
    });
  });

  it("los pines caen dentro de la sala, sin repetir casilla, y los que sobran quedan sin lugar", () => {
    forEveryCase(({ pins }, { w, h }) => {
      const cells = new Set<string>();
      let placed = 0;
      for (const pin of pins) {
        expect(pin.dx === null).toBe(pin.dy === null);
        if (pin.dx === null || pin.dy === null) continue;
        placed++;
        expect(Number.isInteger(pin.dx) && Number.isInteger(pin.dy)).toBe(true);
        expect(pin.dx).toBeGreaterThanOrEqual(0);
        expect(pin.dx).toBeLessThan(w);
        expect(pin.dy).toBeGreaterThanOrEqual(0);
        expect(pin.dy).toBeLessThan(h);
        cells.add(`${pin.dx},${pin.dy}`);
      }
      expect(cells.size).toBe(placed);
      // sin casillas libres, los que sobran van «sin lugar fijo»; con casillas, ninguno queda afuera
      expect(placed).toBe(Math.min(pins.length, w * h));
    });
  });

  it("el jefe siempre trae un enemigo (de cantidad 1) y la entrada nunca", () => {
    forEveryCase(({ pins }, { roomType }) => {
      const enemies = pins.filter((pin) => pin.kind === "enemy");
      if (roomType === "boss") {
        expect(enemies.length).toBeGreaterThanOrEqual(1);
        expect(enemies[0]?.quantity).toBe(1);
      }
      if (roomType === "entrance") expect(enemies).toEqual([]);
    });
  });

  it("cada tipo de sala trae los pines que le tocan", () => {
    const kinds = (roomType: RoomType, seed: number) =>
      new Set(generateRoomContent({ roomType, w: 6, h: 5, seed }).pins.map((pin) => pin.kind));
    const seen = (roomType: RoomType) => {
      const all = new Set<string>();
      for (let seed = 1; seed <= SEEDS; seed++)
        for (const kind of kinds(roomType, seed)) all.add(kind);
      return all;
    };
    // entrada: solo notas; descanso: objetos y PNJ; pasillo: solo trampas
    expect([...seen("entrance")]).toEqual(["note"]);
    expect([...seen("corridor")]).toEqual(["trap"]);
    expect([...seen("rest")].sort()).toEqual(["npc", "object"]);
    expect([...seen("treasure")]).toEqual(expect.arrayContaining(["loot", "trap"]));
    expect([...seen("chamber")]).toEqual(
      expect.arrayContaining(["enemy", "loot", "puzzle", "object", "npc"]),
    );
    // un tesoro siempre trae 1 a 3 botines
    for (let seed = 1; seed <= SEEDS; seed++) {
      const loot = generateRoomContent({ roomType: "treasure", w: 4, h: 4, seed }).pins.filter(
        (pin) => pin.kind === "loot",
      );
      expect(loot.length).toBeGreaterThanOrEqual(1);
      expect(loot.length).toBeLessThanOrEqual(3);
    }
    // el jefe: 1 jefe + esbirros (2 a 4) + botín
    for (let seed = 1; seed <= 50; seed++) {
      const pins = generateRoomContent({ roomType: "boss", w: 6, h: 5, seed }).pins;
      const enemies = pins.filter((pin) => pin.kind === "enemy");
      expect(enemies).toHaveLength(2);
      expect(enemies[1]?.quantity).toBeGreaterThanOrEqual(2);
      expect(enemies[1]?.quantity).toBeLessThanOrEqual(4);
      expect(pins.some((pin) => pin.kind === "loot")).toBe(true);
    }
  });

  it("una sala segura no trae enemigos ni trampas", () => {
    forEveryCase(({ danger, pins }) => {
      if (danger !== "safe") return;
      expect(pins.filter((pin) => pin.kind === "enemy" || pin.kind === "trap")).toEqual([]);
    });
  });

  it("los enemigos de una cámara escalan con el peligro", () => {
    const groups = (danger: string) => {
      const counts: number[] = [];
      for (let seed = 1; seed <= SEEDS; seed++) {
        const content = generateRoomContent({ roomType: "chamber", w: 6, h: 5, seed });
        if (content.danger === danger) {
          counts.push(content.pins.filter((pin) => pin.kind === "enemy").length);
        }
      }
      return counts;
    };
    expect(groups("safe").every((n) => n === 0)).toBe(true);
    expect(Math.max(...groups("low"))).toBeLessThanOrEqual(1);
    expect(Math.min(...groups("medium"))).toBeGreaterThanOrEqual(1);
    expect(Math.min(...groups("high"))).toBeGreaterThanOrEqual(2);
    expect(Math.max(...groups("deadly"))).toBeLessThanOrEqual(3);
  });

  it("en una cámara no se repite la misma etiqueta de pin dos veces", () => {
    forEveryCase(({ pins }) => {
      const labels = pins.map((pin) => `${pin.kind}:${pin.label}`);
      expect(new Set(labels).size).toBe(labels.length);
    });
  });

  it("el texto para leer en voz alta no revela trampas ni secretos", () => {
    forEveryCase(({ readAloud }) => {
      expect(readAloud.toLowerCase()).not.toMatch(/trampa|secret|oculto|veneno/);
    });
  });

  it("el texto no contradice la luz: a oscuras no hay fuego encendido ni cosas que se ven; con luz no hay fuego apagado", () => {
    const sentences = (text: string) => text.split(/(?<=[.!?])\s+/);
    forEveryCase(({ light, description, readAloud }) => {
      const text = `${description} ${readAloud}`;
      if (light === "dark") {
        expect(text).not.toMatch(/encendid|parecen arder|\bse ve\b|telaraña|brillan/);
      }
      if (light === "lit") {
        for (const sentence of sentences(text)) {
          if (/antorcha|brasero|lámpara/.test(sentence)) {
            expect(sentence).not.toMatch(/apagad|vacío|vacía|nadie enciende/);
          }
        }
      }
    });
  });

  it("los esbirros del jefe son los de ese jefe (o los generales si no tiene propios) y se repiten con la semilla", () => {
    const generic = MINIONS.map(([label]) => label);
    const seenBosses = new Set<string>();
    for (let seed = 1; seed <= SEEDS; seed++) {
      const input = { roomType: "boss" as const, w: 6, h: 5, seed };
      const content = generateRoomContent(input);
      expect(generateRoomContent(input)).toEqual(content);
      const [boss, minion] = content.pins.filter((pin) => pin.kind === "enemy");
      seenBosses.add(boss!.label);
      const own = BOSS_MINIONS[boss!.label];
      const allowed = own ? own.map(([label]) => label) : generic;
      expect(allowed, `${boss!.label} con ${minion!.label}`).toContain(minion!.label);
    }
    expect(seenBosses.size).toBeGreaterThanOrEqual(6);
  });

  it("no se repite siempre lo mismo: hay mucha variedad de descripciones", () => {
    for (const roomType of ROOM_TYPES) {
      const descriptions = new Set<string>();
      const readAlouds = new Set<string>();
      for (let seed = 1; seed <= SEEDS; seed++) {
        const content = generateRoomContent({ roomType, w: 4, h: 4, seed });
        descriptions.add(content.description);
        readAlouds.add(content.readAloud);
      }
      expect(descriptions.size, roomType).toBeGreaterThan(150);
      expect(readAlouds.size, roomType).toBeGreaterThan(60);
    }
  });

  it("el tamaño de la sala se nota en el texto de la apertura", () => {
    const small = new Set<string>();
    const big = new Set<string>();
    for (let seed = 1; seed <= 100; seed++) {
      small.add(generateRoomContent({ roomType: "chamber", w: 1, h: 1, seed }).description);
      big.add(generateRoomContent({ roomType: "chamber", w: 6, h: 6, seed }).description);
    }
    expect([...small].some((text) => /minúscul/.test(text))).toBe(true);
    expect([...big].some((text) => /enorme/.test(text))).toBe(true);
    expect([...small].some((text) => /enorme/.test(text))).toBe(false);
  });

  it("un pasillo largo y angosto se describe como tal", () => {
    const texts = new Set<string>();
    for (let seed = 1; seed <= 100; seed++) {
      texts.add(generateRoomContent({ roomType: "corridor", w: 1, h: 12, seed }).description);
    }
    expect(
      [...texts].every((text) => /larg[oa] y estrech[oa]/.test(text.split(". ")[0] ?? "")),
    ).toBe(true);
  });
});

describe("roomSeed", () => {
  it("es determinista y da semillas distintas por índice y por piso", () => {
    expect(roomSeed(42, 3)).toBe(roomSeed(42, 3));
    const seeds = new Set<number>();
    for (let index = 0; index < 200; index++) seeds.add(roomSeed(42, index));
    expect(seeds.size).toBe(200);
    expect(roomSeed(42, 0)).not.toBe(roomSeed(43, 0));
    for (const seed of seeds) {
      expect(Number.isInteger(seed) && seed >= 0 && seed <= 4294967295).toBe(true);
    }
  });
});

describe("addContentToRooms", () => {
  it("le pone contenido a todas las salas del piso, pasillos incluidos", () => {
    const floor = generateFloor({ cols: 30, rows: 20, roomCount: 8, seed: 42 });
    const withContent = addContentToRooms(floor.rooms, 42);
    expect(withContent).toHaveLength(floor.rooms.length);
    withContent.forEach((entry, index) => {
      const { content, ...room } = entry;
      expect(room).toEqual(floor.rooms[index]);
      expect(content).toEqual(
        generateRoomContent({
          roomType: room.roomType,
          w: room.w,
          h: room.h,
          seed: roomSeed(42, index),
        }),
      );
    });
  });

  it("es determinista y cambia con la semilla del piso", () => {
    const floor = generateFloor({ cols: 30, rows: 20, roomCount: 8, seed: 42 });
    expect(addContentToRooms(floor.rooms, 42)).toEqual(addContentToRooms(floor.rooms, 42));
    expect(addContentToRooms(floor.rooms, 42)).not.toEqual(addContentToRooms(floor.rooms, 43));
  });

  it("dos salas iguales del mismo piso no salen idénticas", () => {
    const room = { x: 0, y: 0, w: 4, h: 4, name: "", roomType: "chamber" as const };
    const [a, b] = addContentToRooms([room, room], 5);
    expect(a?.content).not.toEqual(b?.content);
  });
});

describe("roomContentPayload", () => {
  it("pasa el contenido a las claves de la base (snake_case)", () => {
    const content = generateRoomContent({ roomType: "boss", w: 5, h: 5, seed: 3 });
    const payload = roomContentPayload(content);
    expect(payload).toEqual({
      danger: content.danger,
      light: content.light,
      length_text: content.lengthText,
      width_text: content.widthText,
      height_text: content.heightText,
      read_aloud: content.readAloud,
      description: content.description,
      pins: content.pins.map((pin) => ({
        dx: pin.dx,
        dy: pin.dy,
        kind: pin.kind,
        label: pin.label,
        quantity: pin.quantity,
        notes: pin.notes,
      })),
    });
  });
});
