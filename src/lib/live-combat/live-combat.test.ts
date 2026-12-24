import { afterEach, describe, expect, it, vi } from "vitest";
import type { StatKey } from "@/engines/combat/types";
import {
  aimAt,
  applyAttack,
  coverWith,
  defend,
  defenseOptions,
  dropProposal,
  newAttack,
  propose,
  rollAttack,
  takeProposal,
} from "./attack";
import {
  changeHp,
  finish,
  get,
  makeFighter,
  moveTo,
  nameOf,
  passTurn,
  putEffect,
  reinforce,
  removeFighter,
  setAlias,
  setHidden,
  setShown,
  startFight,
  undoClosing,
} from "./fight";
import { resolveNotation } from "./from-app";
import { applyInput } from "./inputs";
import { type PlayerView, playerView } from "./player-view";
import { fightSchema } from "./schema";
import { playerUpdates, takeFromSheets } from "./sync";
import type { Fight, Fighter } from "./types";

const NIRA = "11111111-1111-4111-8111-111111111111";
const BRUNO = "22222222-2222-4222-8222-222222222222";
const label = { hp: () => "vida", used: () => "maná" };

const stats = (v: number, dmg: number): Record<StatKey, string> => ({
  v: `1d${v}`,
  precision: `1d${v}`,
  f: "1d4",
  dmg: `1d${dmg}`,
  dmgD: "",
  dmgM: "",
});
const person = (name: string, extra: Partial<Fighter> = {}) =>
  makeFighter({
    name,
    stats: stats(10, 6),
    hp: 40,
    hpMax: 40,
    mana: 10,
    manaMax: 10,
    abilities: [],
    ...extra,
  });
const nira = () => person("Nira", { pj: NIRA, sheetHp: true });
const bruno = () => person("Bruno", { pj: BRUNO, sheetHp: true });
const wolf = (extra: Partial<Fighter> = {}) => person("Lobo", { hp: 20, hpMax: 20, ...extra });

/** Una pelea con el orden de la lista (sin azar). */
function fightOf(...everyone: Fighter[]): Fight {
  const f = startFight(everyone, 0);
  f.order = everyone.map((c) => c.id);
  f.turn = f.order[0]!;
  const first = everyone[0]!;
  f.seen = first.hidden ? [] : [{ id: first.id, round: 1 }];
  return f;
}
const fighting = (f: Fight, pj = NIRA) => {
  const view = playerView(f, pj);
  if (view?.state !== "fight") throw new Error("no hay pelea a la vista");
  return view as Extract<PlayerView, { state: "fight" }>;
};
/** Los dados que van a salir (caras de un dado de 10, y el azar del crítico). */
const nextRandom = (...values: number[]) => {
  const spy = vi.spyOn(Math, "random");
  for (const value of values) spy.mockReturnValueOnce(value);
  return spy;
};
afterEach(() => vi.restoreAllMocks());

describe("turnos y rondas", () => {
  it("pasa por todos y cierra la ronda", () => {
    const f = fightOf(nira(), wolf(), bruno());
    const names = [0, 1, 2, 3].map(() => {
      const name = nameOf(f, get(f, f.turn)!);
      passTurn(f);
      return `${f.round}:${name}`;
    });
    expect(names).toEqual(["1:Nira", "1:Lobo", "2:Bruno", "2:Nira"]);
  });

  it("el sangrado se descuenta solo al terminar la ronda, y se puede devolver", () => {
    const [n, w] = [nira(), wolf({ hp: 2 })];
    const f = fightOf(n, w);
    putEffect(f, [n.id, w.id], { name: "Sangrado", damage: 3 }, 2, NIRA);
    passTurn(f);
    expect([n.hp, w.hp]).toEqual([40, 2]);
    passTurn(f);
    expect([n.hp, w.hp, w.status]).toEqual([37, 0, "out"]);
    expect(f.closing?.damages).toHaveLength(2);
    undoClosing(f);
    expect([n.hp, w.hp, w.status]).toEqual([40, 2, "in"]);
  });

  it("un refuerzo más rápido que el turno actual espera a la ronda siguiente", () => {
    const f = fightOf(nira(), wolf());
    for (const c of f.people) c.init = 5;
    nextRandom(0.95);
    expect(reinforce(f, person("Oso"))).toBe(2);
    nextRandom(0);
    expect(reinforce(f, person("Rata"))).toBe(1);
  });

  it("cambia el orden contando solo a los que están en pie, y saca a uno del todo", () => {
    const [a, b, c] = [nira(), wolf({ status: "out" }), bruno()];
    const f = fightOf(a, b, c);
    b.status = "out";
    moveTo(f, a.id, 1);
    expect(f.order.at(-1)).toBe(a.id);
    f.turn = c.id;
    removeFighter(f, c.id);
    expect(f.turn).toBe(a.id);
    expect(f.people).toHaveLength(2);
  });
});

describe("lo que ve el jugador", () => {
  it("no recibe nada de un enemigo sin mostrar: ni vida, ni palabra, ni tiradas", () => {
    const [n, w] = [nira(), wolf()];
    const f = fightOf(n, w);
    changeHp(f, [w.id], -13);
    const row = fighting(f).list[1]!;
    // Campo por campo: si alguien suma uno nuevo, esta prueba obliga a pensar si puede salir
    expect(row).toEqual({
      key: w.key,
      name: "Lobo",
      icon: null,
      tone: 8,
      turn: false,
      me: false,
      pj: false,
      word: null,
      hp: null,
      effects: [],
      out: false,
    });
    expect(fighting(f).notices).toEqual([]);
  });

  it("si el GM lo muestra, en palabras o en números; si lo vuelve a tapar, el aviso se calla", () => {
    const [n, w] = [nira(), wolf()];
    const f = fightOf(n, w);
    setShown(f, w.id, { hp: "words" });
    changeHp(f, [w.id], -13);
    expect(fighting(f).list[1]).toMatchObject({ word: "Muy mal", hp: null });
    expect(fighting(f).notices).toEqual(["Lobo: muy mal."]);
    setShown(f, w.id, { hp: "numbers" });
    expect(fighting(f).list[1]).toMatchObject({ hp: { now: 7, max: 20 } });
    setShown(f, w.id, { hp: "" });
    expect(fighting(f).notices).toEqual([]);
  });

  it("ve los estados que causó su personaje, y no los que causó otro", () => {
    const [n, w, b] = [nira(), wolf(), bruno()];
    const f = fightOf(n, w, b);
    putEffect(f, [w.id], { name: "Veneno", damage: 3 }, 3, NIRA);
    putEffect(f, [w.id], { name: "Cegado", damage: 0 }, 2, BRUNO);
    expect(fighting(f, NIRA).list[1]!.effects).toEqual(["Veneno"]);
    expect(fighting(f, BRUNO).list[1]!.effects).toEqual(["Cegado"]);
    setShown(f, w.id, { effects: true });
    expect(fighting(f, NIRA).list[1]!.effects).toEqual(["Veneno", "Cegado"]);
  });

  it("de los compañeros ve la vida en palabras, nunca en números", () => {
    const [n, b] = [nira(), bruno()];
    const f = fightOf(n, b, wolf());
    changeHp(f, [b.id], -33);
    expect(fighting(f).list[1]).toMatchObject({ word: "Al borde", hp: null });
    expect(fighting(f, BRUNO).me.hp).toEqual({ now: 7, max: 40 });
  });

  it("el enemigo que cae sale de la lista sin decir por qué, salvo que el GM muestre su vida", () => {
    const [n, w] = [nira(), wolf()];
    const f = fightOf(n, w);
    changeHp(f, [w.id], -20);
    expect(fighting(f).list.map((c) => c.name)).toEqual(["Nira"]);
    expect(fighting(f).notices).toEqual([]);
    setShown(f, w.id, { hp: "words" });
    expect(fighting(f).list[1]).toMatchObject({ word: "Fuera de combate", out: true });
  });

  it("lo que el GM le oculta de su propia ficha no sale en el celular", () => {
    const n = nira();
    n.secretStats = ["dmg"];
    n.secretHp = true;
    n.abilities = [
      { id: "a", name: "Maldición", text: "", cost: 0, attack: null, onHit: "", secret: true },
    ];
    const f = fightOf(n, wolf());
    // Sin los identificadores: son al azar, y a veces uno trae «1d6»
    const text = JSON.stringify(playerView(f, NIRA)).replace(
      /[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}/g,
      "",
    );
    expect(fighting(f).attacks).toEqual([]);
    expect(fighting(f).me.hp).toBeNull();
    expect(text).not.toContain("Maldición");
    expect(text).not.toContain("1d6");
  });
});

describe("un enemigo oculto", () => {
  /** La misma pelea, con y sin oculto: el celular tiene que recibir exactamente lo mismo en cada paso. */
  const steps = (withHidden: boolean) => {
    const everyone = [
      { ...nira(), id: "n", key: "kn" },
      { ...wolf(), id: "w1", key: "k1" },
      { ...bruno(), id: "b", key: "kb" },
    ];
    const hidden = { ...wolf({ hidden: true }), id: "h", key: "kh" };
    const list = withHidden ? [everyone[0]!, everyone[1]!, hidden, everyone[2]!] : everyone;
    const f = fightOf(...list);
    const views: string[] = [];
    const look = () => views.push(JSON.stringify(playerView(f, NIRA)));
    look();
    putEffect(f, ["n"], { name: "Sangrado", damage: 3 }, 3);
    for (let i = 0; i < 6; i += 1) {
      passTurn(f);
      if (get(f, f.turn)!.hidden) {
        // actúa, le pegan, se cura y le ponen estados: nada de eso se puede notar
        look();
        expect(views.at(-1)).toBe(views.at(-2));
        changeHp(f, ["h"], -9);
        putEffect(f, ["h"], { name: "Aturdido", damage: 0 }, 1, NIRA);
        newAttack(f, "h", "melee");
        aimAt(f, "b");
        look();
        expect(views.at(-1)).toBe(views.at(-2));
        views.splice(-2);
        passTurn(f);
      }
      look();
    }
    return views;
  };

  it("no cambia nada de lo que recibe el jugador", () => {
    expect(steps(true)).toEqual(steps(false));
  });

  it("si es el primero en actuar, para ellos la pelea no empezó", () => {
    const f = fightOf(wolf({ hidden: true }), nira());
    expect(playerView(f, NIRA)).toBeNull();
    passTurn(f);
    expect(fighting(f).turn.name).toBe("Nira");
  });

  it("si cierra la ronda, el sangrado se ve recién con el próximo turno visible", () => {
    const [n, h] = [nira(), wolf({ hidden: true })];
    const f = fightOf(h, n);
    passTurn(f);
    putEffect(f, [n.id], { name: "Sangrado", damage: 3 }, 3);
    const before = playerView(f, NIRA);
    passTurn(f);
    expect(n.hp).toBe(37);
    expect(playerView(f, NIRA)).toEqual(before);
    // y la ficha tampoco lo adelanta
    expect(playerUpdates(f, { hp: "vida", mana: "mana" })[0]!.resources.vida).toBe(40);
    passTurn(f);
    expect(fighting(f).me.hp?.now).toBe(37);
    expect(playerUpdates(f, { hp: "vida", mana: "mana" })[0]!.resources.vida).toBe(37);
  });

  it("no gasta número en los nombres", () => {
    const visible = [wolf(), wolf(), wolf({ hidden: true })];
    const f = startFight([...visible, nira()], 0);
    const names = f.people.filter((c) => !c.hidden && !c.pj).map((c) => nameOf(f, c));
    expect(names.sort()).toEqual(["Lobo 1", "Lobo 2"]);
    setHidden(f, visible[2]!.id, false);
    expect(nameOf(f, visible[2]!)).toBe("Lobo 3");
  });

  it("al taparlo o cambiarle el nombre, el celular no puede saber que es el mismo", () => {
    const [n, w] = [nira(), wolf()];
    const f = fightOf(n, w);
    changeHp(f, [w.id], -1);
    const key = w.key;
    setHidden(f, w.id, true);
    setAlias(f, w.id, "Una sombra");
    setHidden(f, w.id, false);
    const row = fighting(f).list[1]!;
    expect(row).toMatchObject({ name: "Una sombra", icon: null, tone: 8 });
    expect(row.key).not.toBe(key);
    expect(JSON.stringify(playerView(f, NIRA))).not.toContain("Lobo");
  });

  it("no figura entre los objetivos y, si ataca, no manda el pedido de defensa", () => {
    const [n, h] = [nira(), wolf({ hidden: true })];
    const f = fightOf(n, h, wolf());
    const { attack } = fighting(f);
    expect(attack?.sent === false && attack.targets).toHaveLength(1);
    f.turn = h.id;
    newAttack(f, h.id, "melee");
    aimAt(f, n.id);
    expect(fighting(f).request).toBeNull();
  });

  it("nunca se nombra al terminar", () => {
    const f = fightOf(nira(), wolf({ name: "Espectro", hidden: true }));
    finish(f);
    expect(playerView(f, NIRA)).toEqual({ state: "end", rounds: 1, enemies: [] });
  });
});

describe("el ataque guiado", () => {
  const duel = (speed: number, damage: number) => {
    const [n, w] = [nira(), wolf()];
    const f = fightOf(w, n);
    newAttack(f, w.id, "melee");
    nextRandom((speed - 1) / 10, (damage - 1) / 6, 0.5);
    aimAt(f, n.id);
    return { f, n, w };
  };

  it("no cambia la vida hasta que el GM lo aplica", () => {
    const { f, n } = duel(9, 5);
    expect(fighting(f).request).toMatchObject({ from: "Lobo", chosen: null });
    nextRandom(0.2);
    defend(f, "dodge");
    expect(f.attack?.result?.blows).toEqual([{ target: n.id, amount: 5, concentrated: false }]);
    expect(n.hp).toBe(40);
    applyAttack(f);
    expect(n.hp).toBe(35);
    expect(f.attack).toBeNull();
  });

  it("bloquear deja pasar el 85 % de la diferencia y cada concentrado recibe 20 % más", () => {
    const { f, n } = duel(9, 6);
    putEffect(f, [n.id], { name: "Concentrado", damage: 0 }, null);
    nextRandom(0.17);
    defend(f, "block");
    // 85 % de (6 − 2) = 3,4 · con 20 % más, 4,08
    expect(f.attack?.result?.blows[0]).toMatchObject({ amount: 4, concentrated: true });
  });

  it("lo que supera la Reacción entra directo, salvo que esté lejos o preparado", () => {
    const { f, n } = duel(9, 5);
    n.stats.v = "1d4";
    expect(defenseOptions(f)).toEqual([]);
    n.far = true;
    expect(defenseOptions(f)).toEqual(["block"]);
  });

  it("contraatacar mucho más rápido pega primero y el golpe demorado llega después", () => {
    const { f, n, w } = duel(3, 5);
    nextRandom(0.95);
    defend(f, "counter");
    expect(f.attack?.result?.blows).toEqual([]);
    applyAttack(f);
    expect(f.attack).toMatchObject({ from: n.id, target: w.id, origin: "counter", speed: 10 });
    nextRandom(0.5);
    defend(f, "dodge");
    applyAttack(f);
    expect(f.attack?.origin).toBe("delayed");
    applyAttack(f);
    expect(n.hp).toBe(35);
    expect(f.attack).toBeNull();
  });

  it("el que se interpone recibe el golpe solo si llega, y no puede esquivar", () => {
    const { f } = duel(5, 5);
    const b = bruno();
    f.people.push(b);
    f.order.push(b.id);
    nextRandom(0.1);
    coverWith(f, b.id);
    expect(f.attack?.target).not.toBe(b.id);
    nextRandom(0.9);
    coverWith(f, b.id);
    expect(f.attack?.target).toBe(b.id);
    expect(defenseOptions(f)).not.toContain("dodge");
  });
});

describe("lo que manda el jugador", () => {
  const send = (f: Fight, kind: string, payload: unknown, who = NIRA) =>
    applyInput(f, { id: "x", participationId: who, kind, payload }, label);
  const hit = (target: string | null) => ({
    attack: "melee",
    abilityId: null,
    target,
    speed: 9,
    damage: 5,
    crit: false,
  });

  it("su ataque espera a que el GM lo resuelva y no cambia ninguna vida", () => {
    const [n, w] = [nira(), wolf()];
    const f = fightOf(n, w);
    send(f, "attack", hit(w.key));
    expect(f.attack).toMatchObject({ from: n.id, target: w.id, speed: 9, damage: 5 });
    expect(w.hp).toBe(20);
    expect(fighting(f).attack).toMatchObject({ sent: true, target: "Lobo" });
    nextRandom(0);
    defend(f, "dodge");
    applyAttack(f);
    expect(w.hp).toBe(15);
    expect(fighting(f).notices).toEqual(["Tu golpe le entró a Lobo."]);
    expect(fighting(f).attack).toMatchObject({ sent: false, again: true });
  });

  it("mandado mientras actúa un oculto, el celular responde igual y queda en espera", () => {
    const open = fightOf(nira(), wolf());
    send(open, "attack", hit(open.people[1]!.key));
    const [n, h, w] = [nira(), wolf({ hidden: true }), wolf()];
    const f = fightOf(n, h, w);
    passTurn(f);
    send(f, "attack", hit(w.key));
    expect(f.attack).toBeNull();
    expect(f.proposal?.targetId).toBe(w.id);
    expect(fighting(f).attack).toEqual(fighting(open).attack);
    passTurn(f);
    expect(f.proposal).toBeNull();
  });

  it("no puede atacar fuera de su turno ni inventar el costo o el multiplicador", () => {
    const [n, w] = [nira(), wolf()];
    n.abilities = [
      {
        id: "t",
        name: "Tajo",
        text: "",
        cost: 8,
        attack: { kind: "melee", mult: 1.5, crit: 0 },
        onHit: "",
        secret: false,
      },
    ];
    const f = fightOf(n, w);
    send(f, "attack", { ...hit(w.key), abilityId: "t", mult: 99, cost: 0 });
    expect(f.attack).toMatchObject({ mult: 1.5, cost: 8 });
    dropProposal(f);
    n.mana = 3;
    send(f, "attack", { ...hit(w.key), abilityId: "t" });
    expect(f.attack).toBeNull();
    passTurn(f);
    send(f, "attack", hit(w.key));
    expect(f.proposal).toBeNull();
  });

  it("cambia su propia vida y su maná, y lo roto se descarta", () => {
    const n = nira();
    n.abilities = [
      { id: "p", name: "Paso", text: "", cost: 4, attack: null, onHit: "", secret: false },
    ];
    const f = fightOf(n, wolf());
    expect(send(f, "hp", { delta: -12 }).undo).toBe("vida");
    expect(send(f, "mana", { abilityId: "p" }).undo).toBe("maná");
    expect(send(f, "mana", { abilityId: "p" }).undo).toBeNull();
    expect([n.hp, n.mana]).toEqual([28, 6]);
    for (const [kind, payload] of [
      ["hp", { delta: "mucho" }],
      ["borrar", {}],
      ["attack", null],
    ] as const)
      expect(send(f, kind, payload).undo).toBeNull();
    expect(send(f, "hp", { delta: -5 }, "otro").undo).toBeNull();
    expect(n.hp).toBe(28);
  });

  it("una propuesta en espera se puede tomar o dejar pasar", () => {
    const [n, w] = [nira(), wolf()];
    const f = fightOf(n, w);
    newAttack(f, n.id, "melee");
    propose(f, NIRA, { ...hit(w.key), kind: "melee" });
    expect(f.proposal).not.toBeNull();
    f.attack = null;
    takeProposal(f);
    expect(f.attack).not.toBeNull();
    dropProposal(f);
    expect(fighting(f).notices[0]).toBe("El GM dejó pasar tu ataque.");
  });
});

describe("la ficha y lo guardado", () => {
  it("un cambio hecho desde la ficha pasa a la pelea una sola vez", () => {
    const n = nira();
    const f = fightOf(n, wolf());
    const sheet = (now: number, cap: number | null = null) => ({ [NIRA]: { hp: { now, cap } } });
    expect(takeFromSheets(f, sheet(31))).toBe(true);
    expect(n.hp).toBe(31);
    expect(takeFromSheets(f, sheet(31))).toBe(false);
    // la base no deja pasar del máximo escrito: eso no es un cambio
    n.hp = 40;
    expect(takeFromSheets(f, sheet(30, 30))).toBe(false);
  });

  it("la pelea guardada se lee igual", () => {
    const [n, w] = [nira(), wolf()];
    const f = fightOf(n, w);
    putEffect(f, [w.id], { name: "Veneno", damage: 3 }, 3, NIRA);
    newAttack(f, n.id, "melee");
    aimAt(f, w.id);
    rollAttack(f);
    const copy = JSON.parse(JSON.stringify(f));
    expect(fightSchema.parse(copy)).toEqual(copy);
    finish(f);
    const done = JSON.parse(JSON.stringify(f));
    expect(fightSchema.parse(done)).toEqual(done);
  });

  it("pone las variables de la ficha en la notación", () => {
    const vars = { mod: 3, mod_fuerza: -2 };
    expect(resolveNotation("1d20 + @mod", vars)).toBe("1d20 + 3");
    expect(resolveNotation("2d6kh1 + @mod_fuerza", vars)).toBe("2d6kh1 - 2");
    expect(resolveNotation("(1d4 + @mod) * 2", vars)).toBe("(1d4 + 3) * 2");
    expect(resolveNotation("floor(@mod / 2) + 1d8", vars)).toBe("floor(3 / 2) + 1d8");
    expect(resolveNotation("1d20 + @falta", vars)).toBe("");
  });
});
