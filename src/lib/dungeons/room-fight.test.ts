import { describe, expect, it } from "vitest";
import { factoryLibrary, recipeOf } from "@/lib/bestiary/test-library";
import { emptyRecipe } from "@/lib/bestiary/types";
import { makeFighter, startFight } from "@/lib/live-combat/fight";
import { fromScratch } from "@/lib/live-combat/from-app";
import { playerView } from "@/lib/live-combat/player-view";
import { fightSchema } from "@/lib/live-combat/schema";
import { clearedPins, type EnemyPin, roomEnemies } from "./room-fight";

const lib = factoryLibrary();
const PIN = "11111111-1111-4111-8111-111111111111";
const OTHER = "22222222-2222-4222-8222-222222222222";
const ANA = "33333333-3333-4333-8333-333333333333";
const pin = (extra: Partial<EnemyPin> = {}): EnemyPin => ({
  id: PIN,
  label: "",
  quantity: 1,
  playerVisible: true,
  beast: null,
  ...extra,
});
const one = (extra: Partial<EnemyPin>) => roomEnemies(lib, [pin(extra)], "Enemigo")[0]!;

describe("los enemigos de una sala", () => {
  it("la criatura elegida manda, con la etiqueta como nombre", () => {
    const beast = recipeOf(lib, "lobo");
    expect(one({ beast, quantity: 3 })).toMatchObject({ name: "Lobo", count: 3 });
    const named = one({ beast, label: "Colmillo" });
    expect(named.name).toBe("Colmillo");
    expect(named.beast?.name).toBe("Lobo");
    expect(named.guessed).toBe(false);
  });

  it("sin criatura elegida, la busca por la etiqueta", () => {
    expect(one({ label: "Lobo", quantity: 2 })).toMatchObject({ count: 2, guessed: false });
    expect(one({ label: "3 lobos" })).toMatchObject({ name: "Lobo", count: 3 });
    // con cantidad puesta, la cantidad manda
    expect(one({ label: "3 lobos", quantity: 2 }).count).toBe(2);
    const guard = one({ label: "Guardia del portón" });
    expect(guard).toMatchObject({ name: "Guardia del portón", guessed: true });
    expect(guard.beast?.name).toBe("Guardia");
  });

  it("lo que no está en el bestiario entra igual, sin criatura", () => {
    expect(one({ label: "Zorblax" })).toMatchObject({ name: "Zorblax", beast: null });
    expect(one({}).name).toBe("Enemigo");
    // la criatura elegida se borró del bestiario
    expect(one({ beast: emptyRecipe(OTHER), label: "Zorblax" }).beast).toBeNull();
  });

  it("un pin que los jugadores no ven entra oculto", () => {
    expect(one({ label: "Lobo", playerVisible: false }).hidden).toBe(true);
    expect(one({ label: "Lobo" }).hidden).toBe(false);
  });
});

describe("al terminar la pelea", () => {
  const origin = { dungeonId: OTHER, floorId: OTHER, roomId: OTHER, room: "CANARIO-sala" };
  const fightWith = (count: number, placed = count) => {
    const fight = startFight([
      makeFighter({ ...fromScratch("Ana", 20), pj: ANA }),
      ...Array.from({ length: placed }, () => makeFighter({ ...fromScratch("Rata", 5), pin: PIN })),
    ]);
    fight.origin = { ...origin, pins: { [PIN]: count, [OTHER]: 1 } };
    return fight;
  };
  const rats = (fight: ReturnType<typeof fightWith>) =>
    fight.people.filter((person) => person.pin === PIN);

  it("resuelve el pin solo cuando no queda ninguno en pie", () => {
    const fight = fightWith(2);
    expect(clearedPins(fight)).toEqual([]);
    rats(fight)[0]!.status = "out";
    expect(clearedPins(fight)).toEqual([]);
    rats(fight)[1]!.status = "fled";
    expect(clearedPins(fight)).toEqual([PIN]);
  });

  it("si entraron menos de los que hay en la sala, no lo resuelve", () => {
    const fight = fightWith(3, 2);
    for (const rat of rats(fight)) rat.status = "out";
    expect(clearedPins(fight)).toEqual([]);
  });

  it("una pelea sin sala no resuelve nada", () => {
    expect(clearedPins({ people: [], origin: null })).toEqual([]);
  });

  it("se guarda entera y el jugador no recibe ni la sala ni los pines", () => {
    const fight = fightWith(1);
    expect(fightSchema.parse(JSON.parse(JSON.stringify(fight)))).toEqual(fight);
    const view = JSON.stringify(playerView(fight, ANA));
    expect(view).toContain("Rata");
    for (const secret of ["CANARIO-sala", PIN, OTHER, "origin"]) expect(view).not.toContain(secret);
  });
});
