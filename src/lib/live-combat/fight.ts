import { diceMax, rollStat } from "@/engines/combat/dice";
import { ATTACK_STATS, type BasicAttackKind, type StatKey } from "@/engines/combat/types";
import { esLiveCombat } from "@/i18n/live-combat";
import type {
  EffectMod,
  Fight,
  Fighter,
  LiveEffect,
  Notice,
  NoticeTopic,
  PublicNote,
  Shown,
} from "./types";

// La pelea: orden, turnos, vida y efectos. No toca la pantalla ni la base. Las funciones CAMBIAN la pelea que reciben:
// quien las llama trabaja sobre una copia. Lo que ve un jugador se arma aparte, en player-view.ts.

const t = esLiveCombat;

export const lower = (text: string) => text.charAt(0).toLowerCase() + text.slice(1);
export const maxOf = (c: Fighter, stat: StatKey) => diceMax(c.stats[stat], {});
export const rollFor = (c: Fighter, stat: StatKey) =>
  Math.max(0, rollStat(c.stats[stat], {}, Math.random).total);

export const get = (f: Fight, id: string | null | undefined): Fighter | null =>
  (id && f.people.find((c) => c.id === id)) || null;
export const isUp = (c: Fighter | null): c is Fighter => c?.status === "in";
export const people = (f: Fight, ids: readonly string[]) => ids.flatMap((id) => get(f, id) ?? []);

export const newId = () => crypto.randomUUID();

export type FighterInput = Pick<
  Fighter,
  "name" | "stats" | "hp" | "hpMax" | "mana" | "manaMax" | "abilities"
> &
  Partial<Fighter>;

export function makeFighter(input: FighterInput): Fighter {
  return {
    pj: null,
    alias: "",
    side: input.pj ? "party" : "enemy",
    icon: null,
    tone: 8,
    secretStats: [],
    secretHp: false,
    sheetHp: false,
    secretMana: false,
    hidden: false,
    show: { hp: "", effects: false },
    ...structuredClone(input),
    id: newId(),
    key: newId(),
    num: null,
    init: 0,
    far: false,
    status: "in",
    effects: structuredClone(input.effects ?? []),
    charges: [],
    used: null,
    attackedRound: null,
  };
}

// ── Nombres ──────────────────────────────────────────────────────────────────────────────────────────────────────
// El número se da recién cuando los jugadores lo ven con su nombre real: así «Esqueleto 1, Esqueleto 3» nunca delata
// que hay uno escondido.

const isPublic = (c: Fighter) => !c.hidden && !c.alias;

function giveNumber(f: Fight, c: Fighter) {
  if (c.num !== null || !isPublic(c)) return;
  const others = f.people.filter((x) => x !== c && x.name === c.name && x.num !== null);
  c.num = others.length > 0 ? Math.max(...others.map((x) => x.num || 1)) + 1 : 0;
}

/** El nombre que ve el GM. Los que todavía no tienen número se distinguen con una letra. */
export function nameOf(f: Fight, c: Fighter): string {
  if (c.num !== null) return c.num > 0 ? `${c.name} ${c.num}` : c.name;
  const same = f.people.filter((x) => x.name === c.name && x.num === null);
  return same.length > 1 ? `${c.name} ${String.fromCharCode(65 + (same.indexOf(c) % 26))}` : c.name;
}
export const publicName = (f: Fight, c: Fighter) => c.alias || nameOf(f, c);

/** Cómo está, en palabras. */
export function wordOf(c: Fighter): string {
  if (c.status === "fled") return t.words.fled;
  if (c.status === "yielded") return t.words.yielded;
  if (c.status === "out" || c.hp <= 0) return t.words.out;
  const part = c.hp / c.hpMax;
  return part >= 1
    ? t.words.fine
    : part > 0.5
      ? t.words.hurt
      : part > 0.25
        ? t.words.bad
        : t.words.edge;
}

// ── Avisos para los jugadores ────────────────────────────────────────────────────────────────────────────────────
// Nunca se escriben para alguien oculto.

const MAX_NOTICES = 60;
export function notify(
  f: Fight,
  text: string,
  to: string | null = null,
  extra: Partial<Notice> = {},
) {
  f.notices.push({ text, to, ...extra });
  if (f.notices.length > MAX_NOTICES) f.notices.shift();
}

/** El último turno que vieron los jugadores. */
export const lastSeen = (f: Fight) => f.seen.at(-1) ?? null;
const seenRound = (f: Fight) => lastSeen(f)?.round ?? f.round;
/** Para un personaje, la ronda es la que ve su jugador. */
export const roundOf = (f: Fight, c: Fighter) => (c.pj ? seenRound(f) : f.round);

/** ¿Ya pagó esta habilidad en este turno? */
export const alreadyPaid = (f: Fight, c: Fighter, abilityId: string | null) =>
  abilityId !== null && c.used?.abilityId === abilityId && c.used.round === roundOf(f, c);

/** Gasta el maná de una habilidad. */
export function spend(f: Fight, c: Fighter, abilityId: string | null, cost: number) {
  if (cost > 0) c.mana = Math.max(0, c.mana - cost);
  if (!abilityId) return;
  c.used = { abilityId, round: roundOf(f, c) };
  const ability = c.abilities.find((one) => one.id === abilityId);
  if (ability?.uses) ability.uses -= 1;
}

// ── Empezar ──────────────────────────────────────────────────────────────────────────────────────────────────────

type Roll = { c: Fighter; value: number };
/** De mayor a menor; los que empatan vuelven a tirar entre ellos. */
function sortRolls(rolls: Roll[], depth = 0): Fighter[] {
  const groups = Map.groupBy(rolls, (one) => one.value);
  return [...groups.keys()]
    .sort((a, b) => b - a)
    .flatMap((value) => {
      const tied = groups.get(value)!;
      const stuck = depth > 20 || tied.every(({ c }) => maxOf(c, "v") <= 0);
      if (tied.length < 2 || stuck) return tied.map(({ c }) => c);
      return sortRolls(
        tied.map(({ c }) => ({ c, value: rollFor(c, "v") })),
        depth + 1,
      );
    });
}

export function startFight(everyone: Fighter[], now = Date.now()): Fight {
  for (const c of everyone) c.init = rollFor(c, "v");
  const f: Fight = {
    people: everyone,
    order: sortRolls(everyone.map((c) => ({ c, value: c.init }))).map((c) => c.id),
    turn: null,
    round: 1,
    acted: [],
    seen: [],
    notices: [],
    attack: null,
    closing: null,
    proposal: null,
    startedAt: now,
    summary: null,
  };
  // Los que se llaman igual y se ven llevan número, en el orden de la pelea
  const visible = people(f, f.order).filter(isPublic);
  for (const same of Map.groupBy(visible, (c) => c.name).values()) {
    same.forEach((c, index) => (c.num = same.length > 1 ? index + 1 : 0));
  }
  f.turn = f.order.find((id) => isUp(get(f, id))) ?? null;
  see(f);
  return f;
}

/** Recuerda el último turno que los jugadores pudieron ver. */
export function see(f: Fight) {
  const c = get(f, f.turn);
  if (!c || c.hidden) return;
  const last = lastSeen(f);
  if (last?.id === c.id && last.round === f.round) return;
  f.seen.push({ id: c.id, round: f.round });
  if (f.seen.length > 60) f.seen.shift();
}

// ── Turnos y rondas ──────────────────────────────────────────────────────────────────────────────────────────────

/** Quién sigue: el próximo que no actuó; si actuaron todos, el primero de la ronda que viene. */
export function nextTurn(
  f: Fight,
  from: string | null,
  done: readonly string[],
  ok: (c: Fighter | null) => boolean = isUp,
): { id: string | null; newRound: boolean } {
  const pending = (id: string) => !done.includes(id) && ok(get(f, id));
  const at = from ? f.order.indexOf(from) : -1;
  const id = f.order.slice(at + 1).find(pending) ?? f.order.find(pending);
  if (id) return { id, newRound: false };
  return { id: f.order.find((one) => ok(get(f, one))) ?? null, newRound: true };
}

export function passTurn(f: Fight) {
  // Lo que un jugador mandó y nadie resolvió vuelve a la espera: si ahora actúa un oculto, su celular no cambia
  if (f.attack?.proposal) f.proposal = f.attack.proposal;
  f.attack = null;
  f.closing = null;
  if (f.turn) f.acted.push(f.turn);
  let next = nextTurn(f, f.turn, f.acted);
  if (!next.id) return;
  if (next.newRound) {
    closeRound(f);
    // el sangrado pudo dejar fuera al que seguía
    next = { id: f.order.find((id) => isUp(get(f, id))) ?? null, newRound: false };
    if (!next.id) return;
  }
  f.turn = next.id;
  see(f);
  dropLateProposal(f);
}

/** Lo que mandó un jugador vale mientras los jugadores sigan viendo su turno. */
function dropLateProposal(f: Fight) {
  if (f.proposal && get(f, lastSeen(f)?.id)?.pj !== f.proposal.pj) f.proposal = null;
}

export function giveTurn(f: Fight, id: string) {
  if (!isUp(get(f, id))) return;
  if (f.attack?.proposal) f.proposal = f.attack.proposal;
  f.attack = null;
  f.turn = id;
  f.acted = f.acted.filter((one) => one !== id);
  see(f);
  dropLateProposal(f);
}

export const roundsLeft = (effect: LiveEffect, round: number) =>
  effect.until === null ? null : effect.until - round;
export const activeEffects = (c: Fighter, round: number) =>
  c.effects.filter((effect) => effect.until === null || effect.until > round);

/** Cierra la ronda: el sangrado, el veneno y la quemadura se descuentan solos, y vencen los efectos. */
function closeRound(f: Fight) {
  const standing = f.people.filter(isUp);
  const due = standing.flatMap((c) =>
    activeEffects(c, f.round)
      .filter((effect) => effect.damage > 0)
      .map((effect) => ({ c, amount: effect.damage, name: effect.name })),
  );
  f.round += 1;
  f.acted = [];
  const ended = standing.flatMap((c) =>
    c.effects.filter((one) => one.until === f.round).map((one) => ({ id: c.id, name: one.name })),
  );
  for (const c of f.people) {
    // Lo vencido y lo cobrado se guardan un poco más: los jugadores pueden ir un turno atrás
    c.effects = c.effects.filter((one) => one.until === null || one.until > f.round - 3);
    c.charges = c.charges.filter((one) => one.round > f.round - 3);
  }
  const damages = due.flatMap(({ c, amount, name }) => {
    const before = c.hp;
    const wasUp = isUp(c);
    changeHp(f, [c.id], -amount, { from: f.round, reason: name });
    const lost = before - c.hp;
    if (lost === 0) return [];
    const fell = wasUp && !isUp(c);
    c.charges.push({ round: f.round, amount: lost, fell });
    return [{ id: c.id, amount: lost, name, fell }];
  });
  f.closing = { ended, damages };
}

/** Devuelve solo lo que sacó el cierre, sin volver atrás el turno. */
export function undoClosing(f: Fight) {
  if (!f.closing) return;
  for (const damage of f.closing.damages) {
    const c = get(f, damage.id);
    if (!c) continue;
    c.hp = Math.min(c.hpMax, c.hp + damage.amount);
    if (damage.fell && c.status === "out") c.status = "in";
    c.charges = c.charges.filter((one) => one.round !== f.round);
  }
  f.notices = f.notices.filter((notice) => notice.from !== f.round);
  f.closing.damages = [];
}

// ── Vida y efectos ───────────────────────────────────────────────────────────────────────────────────────────────

export function changeHp(
  f: Fight,
  ids: readonly string[],
  delta: number,
  { from = 0, reason = "" }: { from?: number; reason?: string } = {},
) {
  for (const c of people(f, ids)) {
    const word = wordOf(c);
    const before = c.hp;
    c.hp = Math.max(0, Math.min(c.hpMax, c.hp + delta));
    if (c.hp <= 0 && c.status === "in") c.status = "out";
    if (c.hidden || c.hp === before) continue;
    const now = wordOf(c);
    const name = publicName(f, c);
    const change = c.hp - before;
    const about = (topic: NoticeTopic) => ({ about: c.id, topic, from });
    if (c.pj) {
      const text =
        c.hp <= 0
          ? t.notices.youFell
          : c.secretHp
            ? null
            : change < 0
              ? t.notices.youLost(-change, reason && lower(reason))
              : t.notices.youGained(change);
      if (text) notify(f, text, c.pj, { from });
      if (now !== word) notify(f, t.notices.word(name, lower(now)), null, { except: c.pj, from });
    } else if (c.show.hp === "numbers") {
      notify(f, t.notices.numbers(name, c.hp, c.hpMax), null, about("numbers"));
    } else if (c.show.hp === "words" && now !== word) {
      notify(f, t.notices.word(name, lower(now)), null, about("hp"));
    }
    // De un enemigo que el GM no mostró no se escribe nada: ni que perdió, ni que cayó
  }
}

/**
 * Pone un efecto. `cause`: el personaje que lo causó; cada jugador ve en los enemigos solo lo que causó el suyo, mientras
 * dure lo que puso él. El mismo efecto se renueva, no se apila.
 */
export function putEffect(
  f: Fight,
  ids: readonly string[],
  effect: { name: string; damage: number; mods?: EffectMod[] },
  rounds: number | null,
  cause: string | null = null,
) {
  const until = rounds === null ? null : f.round + rounds;
  for (const c of people(f, ids)) {
    const old = activeEffects(c, f.round).find((one) => one.name === effect.name);
    c.effects = c.effects.filter((one) => one.name !== effect.name);
    c.effects.push({
      ...effect,
      rounds,
      until,
      causes: { ...old?.causes, ...(cause ? { [cause]: until } : {}) },
    });
    if (c.hidden) continue;
    const what = lower(effect.name);
    const name = publicName(f, c);
    if (c.pj) {
      notify(f, t.notices.youHave(what), c.pj);
      notify(f, t.notices.word(name, what), null, { except: c.pj });
      continue;
    }
    if (cause) notify(f, t.notices.youCaused(name, what), cause, { about: c.id, topic: "own" });
    if (c.show.effects)
      notify(f, t.notices.word(name, what), null, {
        except: cause,
        about: c.id,
        topic: "effects",
      });
  }
}

export function changeRounds(f: Fight, id: string, name: string, delta: number) {
  const c = get(f, id);
  const effect = c?.effects.find((one) => one.name === name);
  if (!c || !effect || effect.until === null) return;
  effect.until += delta;
  effect.rounds = Math.max(1, (effect.rounds ?? 1) + delta);
  for (const [cause, until] of Object.entries(effect.causes)) {
    if (until !== null) effect.causes[cause] = until + delta;
  }
  if (effect.until <= f.round) removeEffect(f, id, name);
}
export function removeEffect(f: Fight, id: string, name: string) {
  const c = get(f, id);
  if (c) c.effects = c.effects.filter((one) => one.name !== name);
}

// ── Notas de cada turno ──────────────────────────────────────────────────────────────────────────────────────────
// Lo que la app no pudo reflejar. Son del GM; los jugadores ven solo las que él muestra.

export const MAX_NOTES = 200;
export const MAX_NOTE = 500;
export function addNote(f: Fight, text: string, shown = false) {
  const clean = text.trim().slice(0, MAX_NOTE);
  if (!clean) return;
  const note = { id: newId(), round: f.round, who: f.turn, text: clean, shown };
  f.notes = [...(f.notes ?? []), note].slice(-MAX_NOTES);
}
export function showNote(f: Fight, id: string, shown: boolean) {
  const note = f.notes?.find((one) => one.id === id);
  if (note) note.shown = shown;
}
export function removeNote(f: Fight, id: string) {
  f.notes = f.notes?.filter((one) => one.id !== id);
}

/** Las notas mostradas, de la más nueva a la más vieja. Nunca dicen que había alguien oculto. */
export const publicNotes = (f: Fight): PublicNote[] =>
  (f.notes ?? [])
    .filter((one) => one.shown)
    .map((one) => {
      const c = get(f, one.who);
      return { who: c && !c.hidden ? publicName(f, c) : null, text: one.text };
    })
    .reverse();

// ── Lo que hace el GM con cada uno ───────────────────────────────────────────────────────────────────────────────

export function setStatus(f: Fight, id: string, status: Fighter["status"]) {
  const c = get(f, id);
  if (!c) return;
  c.status = status;
  if (status === "in" && c.hp < 1) c.hp = 1;
  if (!c.hidden && (c.pj || c.show.hp)) {
    notify(
      f,
      t.notices.word(publicName(f, c), lower(wordOf(c))),
      null,
      c.pj ? {} : { about: c.id, topic: "hp" },
    );
  }
}

export function setHidden(f: Fight, id: string, hidden: boolean) {
  const c = get(f, id);
  if (!c || c.hidden === hidden) return;
  c.hidden = hidden;
  // Si vuelve a aparecer, el celular no puede saber que es el mismo
  c.key = newId();
  if (hidden) {
    f.seen = f.seen.filter((one) => one.id !== id);
    return;
  }
  giveNumber(f, c);
  notify(f, t.notices.appears(publicName(f, c)), null, { about: c.id });
  see(f);
}

export function setAlias(f: Fight, id: string, alias: string) {
  const c = get(f, id);
  if (!c || c.pj) return;
  c.alias = alias.trim().slice(0, 60);
  c.key = newId();
  giveNumber(f, c);
  // Los avisos ya escritos dicen el nombre de antes
  f.notices = f.notices.filter((notice) => notice.about !== id);
}

export function setShown(f: Fight, id: string, show: Partial<Shown>) {
  const c = get(f, id);
  if (c && !c.pj) c.show = { ...c.show, ...show };
}

/** Entra uno a mitad de la pelea. Devuelve la ronda en que actúa. */
export function reinforce(f: Fight, c: Fighter): number {
  f.people.push(c);
  c.init = rollFor(c, "v");
  giveNumber(f, c);
  const slower = f.order.findIndex((id) => (get(f, id)?.init ?? 0) < c.init);
  const at = slower < 0 ? f.order.length : slower;
  const passed = f.turn !== null && at <= f.order.indexOf(f.turn);
  f.order.splice(at, 0, c.id);
  if (passed) f.acted.push(c.id);
  if (!c.hidden) notify(f, t.notices.arrives(publicName(f, c)), null, { about: c.id });
  return passed ? f.round + 1 : f.round;
}

/** Lo cambia de lugar entre los que siguen en pie. `to`: su posición nueva entre ellos. */
export function moveTo(f: Fight, id: string, to: number) {
  const up = f.order.filter((one) => one !== id && isUp(get(f, one)));
  const next = up[Math.max(0, to)];
  f.order = f.order.filter((one) => one !== id);
  f.order.splice(next ? f.order.indexOf(next) : f.order.length, 0, id);
}

/** Lo saca del todo (entró por error). */
export function removeFighter(f: Fight, id: string) {
  if (f.attack && [f.attack.from, f.attack.target].includes(id)) f.attack = null;
  if (f.turn === id) passTurn(f);
  f.people = f.people.filter((c) => c.id !== id);
  f.order = f.order.filter((one) => one !== id);
  f.seen = f.seen.filter((one) => one.id !== id);
  f.notices = f.notices.filter((notice) => notice.about !== id);
  if (f.closing) {
    f.closing.damages = f.closing.damages.filter((one) => one.id !== id);
    f.closing.ended = f.closing.ended.filter((one) => one.id !== id);
  }
  if (f.turn === id) f.turn = f.order[0] ?? null;
}

// ── Ataques que tiene cada uno ───────────────────────────────────────────────────────────────────────────────────

const KINDS: BasicAttackKind[] = ["melee", "ranged", "magic", "unarmed"];
/** Con qué puede atacar. Desarmado, solo si no tiene arma. */
export const attacksOf = (c: Fighter): BasicAttackKind[] =>
  KINDS.filter(
    (kind) =>
      maxOf(c, ATTACK_STATS[kind].damage) > 0 && (kind !== "unarmed" || maxOf(c, "dmg") <= 0),
  );
export const bestAttack = (c: Fighter): BasicAttackKind | null =>
  attacksOf(c).sort(
    (a, b) => maxOf(c, ATTACK_STATS[b].damage) - maxOf(c, ATTACK_STATS[a].damage),
  )[0] ?? null;

// ── Terminar ─────────────────────────────────────────────────────────────────────────────────────────────────────

export function finish(f: Fight, now = Date.now()) {
  const row = (c: Fighter) => ({
    name: nameOf(f, c),
    word: wordOf(c),
    hp: c.hp,
    max: c.hpMax,
    hidden: c.hidden,
    pj: c.pj,
  });
  const rivals = f.people.filter((c) => c.side === "enemy");
  const seen = lastSeen(f);
  const notes = (f.notes ?? []).map(({ round, who, text, shown }) => {
    const c = get(f, who);
    return { round, who: c ? nameOf(f, c) : "", text, shown };
  });
  const shown = publicNotes(f);
  f.summary = {
    rounds: f.round,
    minutes: Math.max(1, Math.round((now - f.startedAt) / 60000)),
    party: f.people.filter((c) => c.side === "party").map(row),
    enemies: rivals.map(row),
    rested: false,
    lasting: f.people.flatMap((c) => {
      const effects = c.effects
        .filter((one) => one.until === null && one.name !== t.states.concentrated)
        .map(({ name, damage }) => ({ name, damage }));
      return c.pj && effects.length > 0 ? [{ pj: c.pj, name: c.name, effects }] : [];
    }),
    ...(notes.length > 0 ? { notes } : {}),
    // Si nunca vieron un turno, para ellos no hubo pelea
    pub: seen && {
      rounds: seen.round,
      enemies: rivals
        .filter((c) => !c.hidden)
        .map((c) => ({ name: publicName(f, c), word: c.show.hp ? wordOf(c) : null })),
      ...(shown.length > 0 ? { notes: shown } : {}),
    },
  };
  f.attack = null;
  f.proposal = null;
}
