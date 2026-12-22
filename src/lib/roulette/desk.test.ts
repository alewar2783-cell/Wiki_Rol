import { describe, expect, it } from "vitest";
import {
  act,
  type DeskAction,
  type GameSkill,
  idleView,
  lastOutcome,
  maskedOutcome,
  newDesk,
  type PlayerView,
  type Rank,
  RANKS,
  type RouletteState,
  toAbility,
} from "./index";

const labels = {
  rank: "Rango",
  cost: "Costo",
  cooldown: "Recarga",
  duration: "Duración",
  requirements: "Requisitos",
  tags: "Etiquetas",
};
const skill = (id: string, rank: Rank, game = "Uno"): GameSkill => ({
  id,
  name: `Habilidad ${id}`,
  rank,
  game,
  actionType: "Activa",
  cost: "3 de maná",
  cooldown: "",
  range: "10 m",
  duration: "",
  tags: ["fuego"],
  requirements: "",
  description: "Texto",
  effect: "Hace daño",
  gmNotes: "SECRETO",
});
const CATALOG = RANKS.flatMap((rank) => [
  skill(`${rank}1`, rank),
  skill(`${rank}2`, rank),
  skill(`${rank}3`, rank, "Dos"),
]);
const PJ = "11111111-1111-4111-8111-111111111111";
let ids = 0;
const tools = { rng: Math.random, now: 1000, newId: () => `ability-${++ids}` };
const run = (state: RouletteState, action: DeskAction) => {
  const done = act(CATALOG, state, action, { ...tools, now: tools.now + ids }, labels);
  if (!done.ok) throw new Error(done.error.code);
  return done.value;
};
const settings = { participation: PJ, games: ["Uno", "Dos"], mode: "wheel" };

/** Lo que hace `pull_roulette` en la base. */
function pull(state: RouletteState, index = 0): { state: RouletteState; view: PlayerView | null } {
  const option = state.turn?.options[index];
  if (!option) throw new Error("sin turno");
  return {
    view: option.view,
    state: {
      ...state,
      turn: null,
      last: option.last,
      owners: { ...state.owners, [option.key]: option.owner },
      session: {
        ...state.session,
        pity: option.pity,
        out: { ...state.session.out, [option.key]: option.out },
        history: [option.entry, ...state.session.history],
      },
    },
  };
}

describe("tira el GM", () => {
  it("queda en la ficha, en la vista del jugador y fuera de la bolsa", () => {
    const { state, give, views, take } = run(newDesk(), { type: "draw", ...settings });
    const key = state.last?.key ?? "";
    expect(state.session.out[key]?.reason).toBe("drawn");
    expect(state.owners[key]).toEqual({ participation: PJ, ability: give[0]?.ability.id });
    expect(views[0]?.view).toMatchObject({ state: "result", skill: { id: key } });
    expect(take).toEqual([]);
  });

  it("para nadie no escribe ninguna ficha ni vista", () => {
    const done = run(newDesk(), { type: "draw", ...settings, participation: null });
    expect([done.give, done.views]).toEqual([[], []]);
  });

  it("solo salen los juegos elegidos", () => {
    let state = newDesk();
    for (let i = 0; i < 5; i++) {
      state = run(state, { type: "draw", ...settings, games: ["Dos"] }).state;
      expect(CATALOG.find((one) => one.id === state.last?.key)?.game).toBe("Dos");
    }
  });

  it("cartas: elegir una deja las demás en la bolsa", () => {
    const dealt = run(newDesk(), { type: "deal", count: 3, ...settings, mode: "draft" }).state;
    expect(dealt.session.out).toEqual({});
    const { state } = run(dealt, { type: "choose", index: 2 });
    expect(Object.keys(state.session.out)).toEqual([dealt.turn?.options[2]?.key]);
    expect(state.turn).toBeNull();
  });
});

describe("tira el jugador", () => {
  it("antes de tirar, su vista no trae nada de lo sorteado", () => {
    const { state, views, give } = run(newDesk(), { type: "grant", count: null, ...settings });
    expect(give).toEqual([]);
    const text = JSON.stringify(views);
    expect(text).not.toContain(state.turn?.options[0]?.key);
    expect(text).not.toContain("Habilidad");
  });

  it("nunca le llegan las notas del GM, el juego ni otra habilidad", () => {
    const granted = run(newDesk(), { type: "grant", count: 3, ...settings, mode: "draft" });
    const options = granted.state.turn?.options ?? [];
    const seen = JSON.stringify([
      granted.views,
      granted.state.turn?.offerView,
      options.map(({ view }) => view),
    ]);
    expect(seen).not.toContain("SECRETO");
    expect(seen).not.toContain('"game"');
    // Lo que revela una carta es solo esa carta
    const other = options[1]?.key ?? "";
    expect(JSON.stringify(options[0]?.view)).not.toContain(`Habilidad ${other}`);
  });

  it("los casilleros tapados no dicen cuántas hay ni cómo se llaman", () => {
    const { state } = run(newDesk(), { type: "grant", count: null, ...settings });
    const { view } = pull(state);
    if (view?.state !== "result") throw new Error("sin resultado");
    const outcome = maskedOutcome(view, view.id, view.skill);
    expect(outcome.rankPool).toHaveLength(12);
    // Tampoco se lee la que sale antes de que frene
    for (const one of [outcome.skill, ...outcome.rankPool]) expect(one.name).toBe("· · ·");
    expect(outcome.eligibleRanks).toContain(outcome.rank);
  });

  it("con un turno dado no se cambia la bolsa; cancelar la deja como estaba", () => {
    const { state } = run(newDesk(), { type: "grant", count: null, ...settings });
    const blocked = act(CATALOG, state, { type: "toggle", key: "F1" }, tools, labels);
    expect(blocked).toEqual({ ok: false, error: { code: "busy" } });
    const back = run(state, { type: "cancel" });
    expect(back.state).toEqual(newDesk());
    expect(back.views).toEqual([{ participation: PJ, view: { state: "none", mine: [] } }]);
  });

  it("el contador de la Pity avanza igual que cuando tira el GM", () => {
    let state = newDesk();
    for (let i = 0; i < 4; i++) {
      state = pull(run(state, { type: "grant", count: null, ...settings }).state).state;
    }
    expect(state.session.pity).toBe(4);
    state = pull(run(state, { type: "grant", count: null, ...settings }).state).state;
    expect(state.last?.kind).toBe("pity");
    expect(state.session.pity).toBe(0);
  });
});

describe("devolver, sacar y forjar", () => {
  it("devolver la saca de la ficha y de su lista", () => {
    const drawn = run(newDesk(), { type: "draw", ...settings });
    const key = drawn.state.last?.key ?? "";
    const { state, take, views } = run(drawn.state, { type: "restore", key });
    expect(take).toEqual([drawn.give[0]?.ability.id]);
    expect(views).toEqual([{ participation: PJ, view: { state: "none", mine: [] } }]);
    expect([state.session.out, state.owners]).toEqual([{}, {}]);
  });

  it("sacar y volver a poner no toca a nadie; una que ya salió no se saca", () => {
    const out = run(newDesk(), { type: "toggle", key: "F1" });
    expect(out.state.session.out.F1?.reason).toBe("manual");
    expect(out.views).toEqual([]);
    expect(run(out.state, { type: "toggle", key: "F1" }).state.session.out).toEqual({});
    const drawn = run(newDesk(), { type: "draw", ...settings }).state;
    const key = drawn.last?.key ?? "";
    expect(act(CATALOG, drawn, { type: "toggle", key }, tools, labels).ok).toBe(false);
  });

  it("la forja quita las sacrificadas de la ficha y da una mejor", () => {
    let state = newDesk();
    while (idleView(CATALOG, state, PJ).mine.filter(({ rank }) => rank < "S").length < 2) {
      state = run(state, { type: "draw", ...settings }).state;
    }
    const keys = idleView(CATALOG, state, PJ)
      .mine.filter(({ rank }) => rank < "S")
      .slice(0, 2)
      .map(({ id }) => id);
    const done = run(state, { type: "forge", keys, participation: PJ, mode: "wheel" });
    expect(done.take).toEqual(keys.map((key) => state.owners[key]?.ability));
    expect(done.give).toHaveLength(1);
    for (const key of keys) expect(done.state.session.out[key]).toBeUndefined();
    const mine = done.views[0]?.view.mine.map(({ id }) => id) ?? [];
    expect(mine).toContain(done.state.last?.key);
    for (const key of keys) expect(mine).not.toContain(key);
  });

  it("no se funden las de otro personaje", () => {
    const state = run(newDesk(), { type: "draw", ...settings }).state;
    const keys = [state.last?.key ?? "", "F1"];
    const done = act(
      CATALOG,
      state,
      { type: "forge", keys, participation: null, mode: "wheel" },
      tools,
      labels,
    );
    expect(done).toMatchObject({ ok: false, error: { code: "sacrifice-not-in-play" } });
  });
});

it("la habilidad entra entera en la ficha y respeta los topes de la base", () => {
  const one = { ...skill("F1", "F"), extra: { Escalado: "FUE" }, actionType: "Pasiva" };
  const ability = toAbility(one, "id", labels);
  expect(ability).toMatchObject({ name: "Habilidad F1", range: "10 m", nature: "passive" });
  expect(ability.description).toBe(
    "Rango F · Pasiva\n\nHace daño\n\nCosto: 3 de maná\nEscalado: FUE\nEtiquetas: fuego\n\nTexto",
  );
  const long = toAbility({ ...one, name: "a".repeat(300), effect: "b".repeat(5000) }, "id", labels);
  expect([long.name.length, long.description.length]).toEqual([120, 2000]);
});

it("la pantalla del GM gira con los nombres de verdad, solo de las que quedaban", () => {
  const start = run(newDesk(), { type: "toggle", key: "F1" }).state;
  const { state } = run(start, { type: "draw", ...settings });
  const outcome = state.last && lastOutcome(CATALOG, start, state.last);
  expect(outcome?.rankPool.map(({ id }) => id)).toContain(state.last?.key);
  expect(outcome?.rankPool.map(({ id }) => id)).not.toContain("F1");
});
