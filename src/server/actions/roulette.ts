"use server";

import { z } from "zod";
import { esRoulette } from "@/i18n/roulette";
import type { Json } from "@/lib/database.types";
import {
  act,
  type DeskAction,
  type GameSkill,
  isValidOdds,
  parseCatalog,
  parseOdds,
  type PlayerView,
} from "@/lib/roulette";
import { getCombatParticipation } from "@/server/queries/live-combat";
import {
  getPlayerRoulette,
  getRouletteCatalog,
  getRouletteState,
  type RouletteRead,
} from "@/server/queries/roulette";
import { getViewAs } from "@/server/queries/view-as";
import { getWorldContext } from "@/server/queries/worlds";
import { createSupabaseServerClient } from "@/server/supabase";

// La Ruleta. El sorteo se hace acá, como GM, y se guarda con `save_roulette`; un jugador solo puede revelar lo que ya
// se sorteó para él (`pull_roulette`). Quién puede qué lo decide la base.

type Failure = { ok: false; error: string };
type Outcome<T> = ({ ok: true } & T) | Failure;
const errors = esRoulette.errors;
const failure = (error: string): Failure => ({ ok: false, error });
const slug = z.string().min(1).max(100);
const MAX_SKILLS = 5000;

/** El mundo, si quien llama es su GM (y no está en «Ver como…»). */
async function gmWorld(worldSlug: string) {
  const world = await getWorldContext(worldSlug);
  return world?.myRole === "gm" && !(await getViewAs(world)) ? world : null;
}

/** Al azar de verdad: el de siempre se puede adivinar. */
const rng = () => (crypto.getRandomValues(new Uint32Array(1))[0] ?? 0) / 2 ** 32;

const settings = {
  participation: z.uuid().nullable(),
  games: z.array(z.string().max(80)).max(200),
  mode: z.enum(["orb", "wheel", "draft", "slots", "plinko"]),
};
const key = z.string().min(1).max(80);
const cards = z.number().int().min(1).max(5);
const actionInput = z.discriminatedUnion("type", [
  z.object({ type: z.literal("draw"), ...settings }),
  z.object({ type: z.literal("deal"), count: cards, ...settings }),
  z.object({
    type: z.literal("grant"),
    ...settings,
    count: cards.nullable(),
    participation: z.uuid(),
  }),
  z.object({ type: z.literal("choose"), index: z.number().int().min(0).max(4) }),
  z.object({ type: z.literal("cancel") }),
  z.object({ type: z.literal("restore"), key }),
  z.object({ type: z.literal("toggle"), key }),
  z.object({
    type: z.literal("forge"),
    keys: z.array(key).max(3),
    participation: settings.participation,
    mode: settings.mode,
  }),
  z.object({ type: z.literal("odds"), odds: z.unknown() }),
]);
const deskInput = z.object({
  worldSlug: slug,
  playthroughId: z.uuid(),
  version: z.number().int().min(0),
  action: actionInput,
});

/** Una acción del GM. `error` con `read`: no se hizo, y así está ahora. */
export async function actOnRoulette(
  raw: z.input<typeof deskInput>,
): Promise<{ read?: RouletteRead; error?: string }> {
  const parsed = deskInput.safeParse(raw);
  if (!parsed.success) return { error: errors.generic };
  const { worldSlug, playthroughId, version } = parsed.data;
  const world = await gmWorld(worldSlug);
  if (!world) return { error: errors.onlyGm };

  let action: DeskAction;
  if (parsed.data.action.type === "odds") {
    const odds = parseOdds(parsed.data.action.odds);
    if (!isValidOdds(odds)) return { error: esRoulette.odds.invalid };
    action = { type: "odds", odds };
  } else {
    action = parsed.data.action;
  }

  const supabase = await createSupabaseServerClient();
  const [catalog, read] = await Promise.all([
    getRouletteCatalog(world.id),
    getRouletteState(playthroughId),
  ]);
  if (read.version !== version) return { read, error: errors.conflict };
  const done = act(
    catalog,
    read.state,
    action,
    { rng, now: Date.now(), newId: () => crypto.randomUUID() },
    esRoulette.sheetLabels,
  );
  if (!done.ok) return { read, error: errors[done.error.code] };
  const { state, views, give, take } = done.value;
  const { data, error } = await supabase.rpc("save_roulette", {
    p_playthrough_id: playthroughId,
    p_version: version,
    p_state: state as unknown as Json,
    p_views: views as unknown as Json,
    p_give: give as unknown as Json,
    p_take: take,
  });
  if (error) return { read, error: errors.generic };
  if (data === null) return { read: await getRouletteState(playthroughId), error: errors.conflict };
  return { read: { state, version: data } };
}

const readInput = z.object({ worldSlug: slug, playthroughId: z.uuid() });

export async function fetchRoulette(raw: z.input<typeof readInput>): Promise<RouletteRead | null> {
  const parsed = readInput.safeParse(raw);
  if (!parsed.success || !(await gmWorld(parsed.data.worldSlug))) return null;
  return getRouletteState(parsed.data.playthroughId);
}

const loadInput = z.object({
  worldSlug: slug,
  game: z.string().trim().min(1).max(80),
  skills: z.array(z.unknown()).max(MAX_SKILLS),
});

/** Suma un archivo al catálogo. Una habilidad que ya estaba (mismo id) se actualiza. */
export async function loadRouletteSkills(
  raw: z.input<typeof loadInput>,
): Promise<Outcome<{ catalog: GameSkill[]; count: number }>> {
  const parsed = loadInput.safeParse(raw);
  if (!parsed.success) return failure(errors.file);
  const { worldSlug, game, skills: items } = parsed.data;
  const world = await gmWorld(worldSlug);
  if (!world) return failure(errors.onlyGm);
  const skills = parseCatalog(items);
  if (!skills?.length) return failure(errors.file);
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.from("roulette_skills").upsert(
    skills.map(({ id, name, rank, ...data }) => ({
      world_id: world.id,
      key: id,
      game,
      name,
      rank,
      data: data as unknown as NonNullable<Json>,
    })),
    { onConflict: "world_id,key" },
  );
  if (error) return failure(error.code === "23514" ? errors.file : errors.generic);
  return { ok: true, catalog: await getRouletteCatalog(world.id), count: skills.length };
}

const removeInput = z.object({ worldSlug: slug, game: z.string().min(1).max(80) });

/** Quita un juego del catálogo. Lo que ya está en una ficha no se toca. */
export async function removeRouletteGame(
  raw: z.input<typeof removeInput>,
): Promise<Outcome<{ catalog: GameSkill[] }>> {
  const parsed = removeInput.safeParse(raw);
  if (!parsed.success) return failure(errors.generic);
  const world = await gmWorld(parsed.data.worldSlug);
  if (!world) return failure(errors.onlyGm);
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase
    .from("roulette_skills")
    .delete()
    .eq("world_id", world.id)
    .eq("game", parsed.data.game);
  if (error) return failure(errors.generic);
  return { ok: true, catalog: await getRouletteCatalog(world.id) };
}

// ── El jugador ───────────────────────────────────────────────────────────────────────────────────────────────────

/** Lo que ve ahora el jugador. null: no se pudo leer. */
export async function fetchPlayerRoulette(worldSlug: string): Promise<PlayerView | null> {
  const parsed = slug.safeParse(worldSlug);
  const world = parsed.success ? await getWorldContext(parsed.data) : null;
  const participationId = world && (await getCombatParticipation(world));
  return participationId ? getPlayerRoulette(participationId) : null;
}

const pullInput = z.object({
  worldSlug: slug,
  /** Qué carta elige; null, tirar o repartir. */
  choice: z.number().int().min(0).max(4).nullable(),
});

/** El jugador usa el turno que le dio el GM. */
export async function pullRoulette(
  raw: z.input<typeof pullInput>,
): Promise<Outcome<{ view: PlayerView }>> {
  const parsed = pullInput.safeParse(raw);
  if (!parsed.success) return failure(errors.generic);
  const world = await getWorldContext(parsed.data.worldSlug);
  const participationId = world && (await getCombatParticipation(world));
  if (!participationId) return failure(errors.notYourTurn);
  const supabase = await createSupabaseServerClient();
  const { choice } = parsed.data;
  const { error } = await supabase.rpc("pull_roulette", {
    p_participation_id: participationId,
    ...(choice === null ? {} : { p_choice: choice }),
  });
  if (error) return failure(error.code === "42501" ? errors.notYourTurn : errors.generic);
  return { ok: true, view: await getPlayerRoulette(participationId) };
}
