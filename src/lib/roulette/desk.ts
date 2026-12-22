import { DRAFT_MAX, DRAFT_MIN } from "./config";
import {
  commitOption,
  createInitialState,
  disableSkills,
  draw,
  drawOptions,
  isAvailable,
  nextEligibleRanks,
  restoreSkills,
  sacrifice,
} from "./engine";
import { DEFAULT_ODDS, type OddsConfig } from "./odds";
import type {
  DrawKind,
  GachaError,
  HistoryEntry,
  OutEntry,
  Outcome,
  Rank,
  Result,
  Rng,
  SessionState,
  Skill,
} from "./types";

// La mesa de la ruleta: qué cambia con cada acción del GM y qué ve cada jugador. Puro, sin base ni navegador.
// La forma de `turn` la lee también `pull_roulette` (20261227120000_roulette.sql): cambiarla pide una migración.

/** Una habilidad del catálogo con el juego del que viene. */
export type GameSkill = Skill & { game: string };
/** Lo que un jugador puede ver de una habilidad: sin las notas del GM ni de qué juego viene. */
export type PublicSkill = Omit<Skill, "gmNotes">;

/** De quién es una habilidad que salió. `ability`: la fila que se creó en su ficha. */
export type Owner = { participation: string | null; ability: string | null };

/** La última tirada, para que la pantalla del GM la muestre girando. */
export type LastDraw = {
  entryId: string;
  kind: DrawKind;
  key: string;
  rank: Rank;
  rolledRank: Rank;
  eligible: Rank[];
  mode: string;
  participation: string | null;
};

/** La fila que se crea en la ficha. */
export type NewAbility = {
  id: string;
  name: string;
  range: string;
  description: string;
  nature: "active" | "passive" | null;
};

type Shown = { mode: string; eligible: Rank[] };
export type PlayerView = { mine: PublicSkill[] } & (
  | { state: "none" }
  | ({ state: "turn"; cards: number | null } & Shown)
  | ({ state: "offer"; kind: DrawKind; options: PublicSkill[] } & Shown)
  | ({ state: "result"; id: string; kind: DrawKind; skill: PublicSkill } & Shown)
);

/** Una opción ya sorteada, con todo lo que hay que escribir si se elige. */
export type TurnOption = {
  key: string;
  pity: number;
  out: OutEntry;
  entry: HistoryEntry;
  owner: Owner;
  last: LastDraw;
  ability: NewAbility | null;
  view: PlayerView | null;
};
export type Turn = {
  by: "gm" | "player";
  participation: string | null;
  mode: string;
  options: TurnOption[];
  /** Solo en el modo de cartas de un jugador: lo que ve al repartir. */
  offerView: PlayerView | null;
  offered: boolean;
};

export type RouletteState = {
  session: SessionState;
  owners: Record<string, Owner>;
  odds: OddsConfig;
  turn: Turn | null;
  last: LastDraw | null;
};

export type DrawSettings = {
  /** Para quién es; null, para nadie. */
  participation: string | null;
  /** De qué juegos. */
  games: string[];
  mode: string;
};
export type DeskAction =
  | ({ type: "draw" } & DrawSettings)
  | ({ type: "deal"; count: number } & DrawSettings)
  | { type: "choose"; index: number }
  | ({ type: "grant"; count: number | null } & DrawSettings & { participation: string })
  | { type: "cancel" }
  | { type: "restore"; key: string }
  | { type: "toggle"; key: string }
  | { type: "forge"; keys: string[]; participation: string | null; mode: string }
  | { type: "odds"; odds: OddsConfig };

export type DeskChange = {
  state: RouletteState;
  views: { participation: string; view: PlayerView }[];
  give: { participation: string; ability: NewAbility }[];
  take: string[];
};
export type DeskError = GachaError | { code: "busy" } | { code: "gone" };
export type DeskTools = { rng: Rng; now: number; newId: () => string };

export function newDesk(): RouletteState {
  return { session: createInitialState(), owners: {}, odds: DEFAULT_ODDS, turn: null, last: null };
}

export function publicSkill(skill: Skill): PublicSkill {
  // Campo por campo: algo nuevo en el catálogo no le llega al jugador sin que alguien lo decida
  const { id, name, rank, actionType, cost, cooldown, range, duration, tags } = skill;
  const { requirements, description, effect, extra } = skill;
  return {
    id,
    name,
    rank,
    actionType,
    cost,
    cooldown,
    range,
    duration,
    tags,
    requirements,
    description,
    effect,
    ...(extra ? { extra } : {}),
  };
}

const cut = (text: string, max: number) =>
  text.length <= max ? text : `${text.slice(0, max - 1).trimEnd()}…`;

/** La habilidad como entra en la ficha. Lo que no tiene campo propio va en la descripción. */
export function toAbility(skill: Skill, id: string, labels: AbilityLabels): NewAbility {
  const lines: [string, string][] = [
    [labels.cost, skill.cost],
    [labels.cooldown, skill.cooldown],
    [labels.duration, skill.duration],
    [labels.requirements, skill.requirements],
    ...Object.entries(skill.extra ?? {}),
    [labels.tags, skill.tags.join(", ")],
  ];
  const text = [
    [`${labels.rank} ${skill.rank}`, skill.actionType].filter(Boolean).join(" · "),
    skill.effect,
    lines.flatMap(([label, value]) => (value ? [`${label}: ${value}`] : [])).join("\n"),
    skill.description,
  ];
  const passive = /^\s*pasiv/i.test(skill.actionType);
  return {
    id,
    name: cut(skill.name, 120),
    range: cut(skill.range, 120),
    description: cut(text.filter(Boolean).join("\n\n"), 2000),
    nature: passive ? "passive" : skill.actionType ? "active" : null,
  };
}
export type AbilityLabels = Record<
  "rank" | "cost" | "cooldown" | "duration" | "requirements" | "tags",
  string
>;

/** Lo que ya le tocó a un personaje, lo último primero. */
export function skillsOf(
  catalog: readonly GameSkill[],
  state: RouletteState,
  participation: string | null,
): GameSkill[] {
  return catalog
    .filter(
      ({ id }) =>
        state.session.out[id]?.reason === "drawn" &&
        (state.owners[id]?.participation ?? null) === participation,
    )
    .sort((a, b) => (state.session.out[b.id]?.at ?? 0) - (state.session.out[a.id]?.at ?? 0));
}

/** La vista de un jugador cuando no le toca nada. */
export function idleView(
  catalog: readonly GameSkill[],
  state: RouletteState,
  participation: string,
): PlayerView {
  return { state: "none", mine: skillsOf(catalog, state, participation).map(publicSkill) };
}

/** Aplica una acción del GM. No escribe nada: devuelve qué guardar. */
export function act(
  catalog: readonly GameSkill[],
  state: RouletteState,
  action: DeskAction,
  tools: DeskTools,
  labels: AbilityLabels,
): Result<DeskChange, DeskError> {
  const { rng, now, newId } = tools;
  const same = (next: RouletteState, extra: Partial<DeskChange> = {}) => ({
    ok: true as const,
    value: { state: next, views: [], give: [], take: [], ...extra },
  });
  const fail = (code: "busy" | "gone") => ({ ok: false as const, error: { code } });
  const idle = (next: RouletteState, participation: string | null | undefined) =>
    participation ? [{ participation, view: idleView(catalog, next, participation) }] : [];

  /** Todo lo que hay que escribir si sale esta. `base`: el estado sobre el que se tira. */
  const option = (
    outcome: Outcome,
    base: RouletteState,
    after: SessionState,
    who: { participation: string | null; mode: string },
  ): TurnOption => {
    const { participation, mode } = who;
    const key = outcome.skill.id;
    const ability = participation ? toAbility(outcome.skill, newId(), labels) : null;
    const { kind, rank, rolledRank, eligibleRanks: eligible, entryId } = outcome;
    return {
      key,
      pity: after.pity,
      out: { reason: "drawn", at: now },
      entry: after.history[0] as HistoryEntry, // recién agregada por el motor
      owner: { participation, ability: ability?.id ?? null },
      last: { entryId, kind, key, rank, rolledRank, eligible, mode, participation },
      ability,
      view:
        participation === null
          ? null
          : {
              state: "result",
              id: entryId,
              kind,
              mode,
              eligible,
              skill: publicSkill(outcome.skill),
              mine: [publicSkill(outcome.skill), ...idleView(catalog, base, participation).mine],
            },
    };
  };
  /** Lo mismo que hace `pull_roulette`, para cuando tira el GM. */
  const apply = (picked: TurnOption, base: RouletteState, session: SessionState, take: string[]) =>
    same(
      {
        ...base,
        session,
        owners: { ...base.owners, [picked.key]: picked.owner },
        turn: null,
        last: picked.last,
      },
      {
        take,
        give:
          picked.owner.participation && picked.ability
            ? [{ participation: picked.owner.participation, ability: picked.ability }]
            : [],
        views:
          picked.owner.participation && picked.view
            ? [{ participation: picked.owner.participation, view: picked.view }]
            : [],
      },
    );

  // Con un turno dado, cualquier otra cosa cambiaría una bolsa de la que ya se sorteó
  if (state.turn && action.type !== "cancel" && action.type !== "choose") return fail("busy");
  const { session, odds } = state;

  switch (action.type) {
    case "draw": {
      const bag = catalog.filter((skill) => action.games.includes(skill.game));
      const result = draw(bag, session, rng, now, { odds });
      if (!result.ok) return result;
      const after = result.value.state;
      return apply(option(result.value.outcome, state, after, action), state, after, []);
    }
    case "deal":
    case "grant": {
      const bag = catalog.filter((skill) => action.games.includes(skill.game));
      const cards = action.count;
      const result = drawOptions(
        bag,
        session,
        Math.min(Math.max(cards ?? 1, DRAFT_MIN), DRAFT_MAX),
        rng,
        now,
        { odds },
      );
      if (!result.ok) return result;
      const by = action.type === "grant" ? "player" : "gm";
      const { participation, mode } = action;
      const options = result.value.map((one) =>
        option(one, state, commitOption(session, one, now), { participation, mode }),
      );
      const eligible = nextEligibleRanks(session, { odds });
      const mine = participation ? idleView(catalog, state, participation).mine : [];
      const offerView: PlayerView | null =
        by === "player" && cards !== null
          ? {
              state: "offer",
              mode,
              eligible,
              mine,
              kind: result.value[0]?.kind ?? "normal",
              options: result.value.map((one) => publicSkill(one.skill)),
            }
          : null;
      const turn: Turn = { by, participation, mode, options, offerView, offered: false };
      return same(
        { ...state, turn },
        by === "player" && participation
          ? {
              views: [
                {
                  participation,
                  view: { state: "turn", mode, eligible, mine, cards: cards && options.length },
                },
              ],
            }
          : {},
      );
    }
    case "choose": {
      const picked = state.turn?.by === "gm" ? state.turn.options[action.index] : undefined;
      if (!picked) return fail("gone");
      const after: SessionState = {
        ...session,
        pity: picked.pity,
        out: { ...session.out, [picked.key]: picked.out },
        history: [picked.entry, ...session.history],
      };
      return apply(picked, state, after, []);
    }
    case "cancel": {
      const next = { ...state, turn: null };
      return same(next, {
        views: state.turn?.by === "player" ? idle(next, state.turn.participation) : [],
      });
    }
    case "restore": {
      const owner = state.owners[action.key];
      const owners = { ...state.owners };
      delete owners[action.key];
      const next = { ...state, owners, session: restoreSkills(session, [action.key]) };
      return same(next, {
        take: owner?.ability ? [owner.ability] : [],
        views: idle(next, owner?.participation),
      });
    }
    case "toggle": {
      if (session.out[action.key]?.reason === "drawn") return fail("gone");
      return same({
        ...state,
        session: isAvailable(session, action.key)
          ? disableSkills(session, [action.key], now)
          : restoreSkills(session, [action.key]),
      });
    }
    case "forge": {
      const { keys, participation } = action;
      // Solo se funden las que ya tiene: las de otro personaje no son suyas para ofrecer
      const own = new Set(skillsOf(catalog, state, participation).map((skill) => skill.id));
      const strange = keys.find((key) => !own.has(key));
      if (strange) return { ok: false, error: { code: "sacrifice-not-in-play", skillId: strange } };
      const result = sacrifice(catalog, session, keys, rng, now, odds);
      if (!result.ok) return result;
      const base: RouletteState = {
        ...state,
        session: restoreSkills(session, keys),
        owners: Object.fromEntries(
          Object.entries(state.owners).filter(([key]) => !keys.includes(key)),
        ),
      };
      const take = keys.flatMap((key) => state.owners[key]?.ability ?? []);
      const after = result.value.state;
      return apply(option(result.value.outcome, base, after, action), base, after, take);
    }
    case "odds":
      return same({ ...state, odds: action.odds });
  }
}

/** Casilleros de la animación del jugador: siempre los mismos, para no contar cuántas habilidades hay. */
const SLOTS = 12;

/** Una habilidad que el jugador puede ver, como la piden los modos visuales. */
export function openOutcome(
  view: Shown & { kind: DrawKind },
  id: string,
  skill: PublicSkill,
): Outcome {
  const { rank } = skill;
  const eligibleRanks = view.eligible.includes(rank) ? view.eligible : [...view.eligible, rank];
  return {
    entryId: id,
    kind: view.kind,
    skill,
    rank,
    rolledRank: rank,
    eligibleRanks,
    rankPool: [skill],
  };
}

/** Lo que gira en la pantalla del jugador: todo tapado, también la que sale, que se ve recién al final. */
export function maskedOutcome(
  view: Shown & { kind: DrawKind },
  id: string,
  skill: PublicSkill,
): Outcome {
  const rankPool = Array.from({ length: SLOTS }, (_, index): Skill => ({
    ...skill,
    id: `hidden-${index}`,
    name: "· · ·",
    actionType: "· · ·",
  }));
  return { ...openOutcome(view, id, skill), skill: rankPool[0] as Skill, rankPool };
}

/** La última tirada como la necesita la animación del GM, con los nombres de verdad. */
export function lastOutcome(
  catalog: readonly GameSkill[],
  state: RouletteState,
  last: LastDraw,
): Outcome | null {
  const skill = catalog.find((one) => one.id === last.key);
  if (!skill) return null;
  const { entryId, kind, rank, rolledRank, eligible } = last;
  const rankPool = catalog.filter(
    (one) => one.rank === rank && (one.id === skill.id || isAvailable(state.session, one.id)),
  );
  return { entryId, kind, skill, rank, rolledRank, eligibleRanks: eligible, rankPool };
}
