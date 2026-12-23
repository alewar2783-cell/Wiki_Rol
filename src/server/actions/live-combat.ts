"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { esCombat } from "@/i18n/combat";
import { esLiveCombat } from "@/i18n/live-combat";
import type { Json } from "@/lib/database.types";
import { clearedPins } from "@/lib/dungeons/room-fight";
import type { FighterInput } from "@/lib/live-combat/fight";
import { get, lastSeen } from "@/lib/live-combat/fight";
import { type InboxRow, playerInputSchema } from "@/lib/live-combat/inputs";
import { fightSchema } from "@/lib/live-combat/schema";
import { playerUpdates } from "@/lib/live-combat/sync";
import type { Fight } from "@/lib/live-combat/types";
import { getWorldCombatSettings } from "@/server/queries/combat";
import {
  type CombatRead,
  getCombatParticipation,
  getInbox,
  getOpenCombat,
  getPlayerCombat,
  getSheetNumbers,
  type PlayerCombat,
  readFighter,
  type SheetNumbers,
} from "@/server/queries/live-combat";
import { getViewAs } from "@/server/queries/view-as";
import { getWorldContext } from "@/server/queries/worlds";
import { createSupabaseServerClient } from "@/server/supabase";

// Combate en vivo. La pelea la lleva la pantalla del GM: acá se guarda, y se arma lo que ve cada jugador. Quién puede
// escribir lo decide la base (start_live_combat, save_live_combat y send_combat_input).

type Failure = { ok: false; error: string };
type Outcome<T = object> = ({ ok: true } & T) | Failure;
const errors = esLiveCombat.errors;
const failure = (error: string): Failure => ({ ok: false, error });

const slug = z.string().min(1).max(100);

/** El mundo, si quien llama es su GM (y no está en «Ver como…») y usa Rolleandou. */
async function gmDesk(worldSlug: string) {
  const world = await getWorldContext(worldSlug);
  if (!world || world.myRole !== "gm") return failure(errors.onlyGm);
  if (await getViewAs(world)) return failure(errors.viewAs);
  const settings = await getWorldCombatSettings(world.id);
  if (settings.system !== "rolleandou") return failure(esCombat.errors.notEnabled);
  return { ok: true as const, world, map: settings.statMap };
}

const statusOf = (fight: Fight) => (fight.summary ? "finished" : "active");

const startInput = z.object({ worldSlug: slug, playthroughId: z.uuid(), fight: fightSchema });

export async function startCombat(
  raw: z.input<typeof startInput>,
): Promise<Outcome<{ id: string }>> {
  const parsed = startInput.safeParse(raw);
  if (!parsed.success) return failure(errors.invalid);
  const { worldSlug, playthroughId, fight } = parsed.data;
  const desk = await gmDesk(worldSlug);
  if (!desk.ok) return desk;
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("start_live_combat", {
    p_playthrough_id: playthroughId,
    p_state: fight as unknown as Json,
    p_views: playerUpdates(fight, desk.map) as unknown as Json,
  });
  if (error) return failure(error.code === "23505" ? errors.open : errors.generic);
  return { ok: true, id: data };
}

const saveInput = z.object({
  worldSlug: slug,
  id: z.uuid(),
  version: z.number().int().min(1),
  fight: fightSchema,
  /** Cómo se llama en «Deshacer»; null, no se deshace. */
  undo: z.string().min(1).max(400).nullable(),
  /** Los mensajes de jugadores ya aplicados. */
  consumed: z.array(z.uuid()).max(500),
});

/** Guarda un cambio. `version` null: otra pantalla guardó antes y no se escribió nada. */
export async function saveCombat(
  raw: z.input<typeof saveInput>,
): Promise<Outcome<{ version: number | null }>> {
  const parsed = saveInput.safeParse(raw);
  if (!parsed.success) return failure(errors.invalid);
  const { worldSlug, id, version, fight, undo, consumed } = parsed.data;
  const desk = await gmDesk(worldSlug);
  if (!desk.ok) return desk;
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("save_live_combat", {
    p_id: id,
    p_version: version,
    p_status: statusOf(fight),
    p_state: fight as unknown as Json,
    p_views: playerUpdates(fight, desk.map) as unknown as Json,
    ...(undo ? { p_undo: undo.slice(0, 200) } : {}),
    p_consumed: consumed,
  });
  if (error) return failure(errors.generic);
  return { ok: true, version: data };
}

const combatInput = z.object({
  worldSlug: slug,
  id: z.uuid(),
  version: z.number().int().min(1),
});

/** Vuelve al estado de antes del último cambio. */
export async function undoCombat(
  raw: z.input<typeof combatInput>,
): Promise<Outcome<{ combat: CombatRead | null }>> {
  const parsed = combatInput.safeParse(raw);
  if (!parsed.success) return failure(errors.invalid);
  const { worldSlug, id, version } = parsed.data;
  const desk = await gmDesk(worldSlug);
  if (!desk.ok) return desk;
  const supabase = await createSupabaseServerClient();
  const [last, now] = await Promise.all([
    supabase
      .from("live_combat_undos")
      .select("id, state")
      .eq("combat_id", id)
      .order("id", { ascending: false })
      .limit(1)
      .maybeSingle(),
    supabase.from("live_combats").select("playthrough_id, state").eq("id", id).maybeSingle(),
  ]);
  if (last.error || now.error || !now.data) return failure(errors.generic);
  const playthroughId = now.data.playthrough_id;
  if (last.data) {
    const fight = fightSchema.parse(last.data.state);
    const current = fightSchema.safeParse(now.data.state);
    // Lo que un jugador mandó mientras tanto no se pierde, si en ese momento era su turno
    const proposal = current.success ? current.data.proposal : null;
    if (
      proposal &&
      !fight.proposal &&
      !fight.attack?.proposal &&
      get(fight, lastSeen(fight)?.id)?.pj === proposal.pj
    ) {
      fight.proposal = proposal;
    }
    const { error } = await supabase.rpc("save_live_combat", {
      p_id: id,
      p_version: version,
      p_status: statusOf(fight),
      p_state: fight as unknown as Json,
      p_views: playerUpdates(fight, desk.map) as unknown as Json,
      p_pop: last.data.id,
    });
    if (error) return failure(errors.generic);
  }
  return { ok: true, combat: await getOpenCombat(playthroughId) };
}

/**
 * Cierra el resumen para armar otra pelea. De la que terminó queda solo el resumen. Si se armó en una sala de mazmorra,
 * sus enemigos vencidos quedan resueltos en esta partida.
 */
export async function closeCombat(raw: z.input<typeof combatInput>): Promise<Outcome> {
  const parsed = combatInput.safeParse(raw);
  if (!parsed.success) return failure(errors.invalid);
  const { worldSlug, id, version } = parsed.data;
  const desk = await gmDesk(worldSlug);
  if (!desk.ok) return desk;
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase
    .from("live_combats")
    .select("state, playthrough_id")
    .eq("id", id)
    .eq("world_id", desk.world.id)
    .maybeSingle();
  const fight = fightSchema.safeParse(data?.state);
  if (!data || !fight.success || !fight.data.summary) return failure(errors.noFight);
  const cleared = clearedPins(fight.data);
  if (cleared.length > 0) {
    // (un pin pudo borrarse mientras se peleaba)
    const pins = await supabase
      .from("dungeon_pins")
      .select("id")
      .eq("world_id", desk.world.id)
      .in("id", cleared);
    if (pins.error) return failure(errors.generic);
    const { error } = await supabase.from("dungeon_pin_states").upsert(
      pins.data.map((pin) => ({
        playthrough_id: data.playthrough_id,
        pin_id: pin.id,
        world_id: desk.world.id,
        resolved: true,
      })),
      { onConflict: "playthrough_id,pin_id" },
    );
    if (error) return failure(errors.generic);
    revalidatePath("/w/[worldSlug]/mazmorras/[dungeonId]", "page");
  }
  const { error } = await supabase.rpc("save_live_combat", {
    p_id: id,
    p_version: version,
    p_status: "closed",
    p_state: { summary: fight.data.summary } as unknown as Json,
    p_views: fight.data.people.flatMap((c) =>
      c.pj && fight.data.summary?.pub ? [{ participation: c.pj, view: { state: "none" } }] : [],
    ) as unknown as Json,
  });
  return error ? failure(errors.generic) : { ok: true };
}

const restInput = z.object({ worldSlug: slug, participationIds: z.array(z.uuid()).max(40) });

/** «Descansar» en las fichas del grupo: apaga los temporales y recupera los usos. La vida la guarda la pelea. */
export async function restParty(raw: z.input<typeof restInput>): Promise<Outcome> {
  const parsed = restInput.safeParse(raw);
  if (!parsed.success) return failure(errors.invalid);
  const desk = await gmDesk(parsed.data.worldSlug);
  if (!desk.ok) return desk;
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("character_sheets")
    .select("id")
    .eq("world_id", desk.world.id)
    .eq("kind", "character")
    .in("participation_id", parsed.data.participationIds);
  if (error) return failure(errors.generic);
  const rested = await Promise.all(
    data.map((sheet) => supabase.rpc("rest_sheet", { p_sheet_id: sheet.id })),
  );
  return rested.some((one) => one.error) ? failure(errors.generic) : { ok: true };
}

const sheetInput = z.object({ worldSlug: slug, sheetId: z.uuid() });

/** Una mini-ficha o un modelo, para sumarlo a la pelea. */
export async function loadFighter(
  raw: z.input<typeof sheetInput>,
): Promise<Outcome<{ fighter: FighterInput }>> {
  const parsed = sheetInput.safeParse(raw);
  if (!parsed.success) return failure(errors.invalid);
  const desk = await gmDesk(parsed.data.worldSlug);
  if (!desk.ok) return desk;
  try {
    const read = await readFighter(desk.world.id, parsed.data.sheetId, desk.map, null);
    return read ? { ok: true, fighter: read.fighter } : failure(errors.load);
  } catch {
    return failure(errors.load);
  }
}

const refreshInput = z.object({ worldSlug: slug, playthroughId: z.uuid() });

/** Lo último guardado, lo que mandaron los jugadores y los números de sus fichas. */
export async function refreshCombat(
  raw: z.input<typeof refreshInput>,
): Promise<
  Outcome<{ combat: CombatRead | null; inbox: InboxRow[]; numbers: Record<string, SheetNumbers> }>
> {
  const parsed = refreshInput.safeParse(raw);
  if (!parsed.success) return failure(errors.invalid);
  const desk = await gmDesk(parsed.data.worldSlug);
  if (!desk.ok) return desk;
  const { playthroughId } = parsed.data;
  try {
    // El buzón primero: así la pelea que se lee nunca es más vieja que un mensaje ya aplicado
    const inbox = await getInbox(playthroughId);
    const [combat, numbers] = await Promise.all([
      getOpenCombat(playthroughId),
      getSheetNumbers(playthroughId, desk.map),
    ]);
    return { ok: true, combat, inbox, numbers };
  } catch {
    return failure(errors.generic);
  }
}

// ── El jugador ───────────────────────────────────────────────────────────────────────────────────────────────────

/** Vuelve a leer lo que ve el jugador. null: no se pudo (la pantalla conserva lo que tenía). */
export async function fetchPlayerCombat(worldSlug: string): Promise<PlayerCombat | null> {
  if (!slug.safeParse(worldSlug).success) return null;
  try {
    const world = await getWorldContext(worldSlug);
    const participationId = world && (await getCombatParticipation(world));
    return participationId ? await getPlayerCombat(participationId) : null;
  } catch {
    return null;
  }
}

const sendSchema = z.object({ worldSlug: slug, input: playerInputSchema });

/**
 * El jugador manda algo. La respuesta es la misma actúe quien actúe: si llegó tarde, no se le dice (contaría de quién es
 * el turno de verdad).
 */
export async function sendCombatInput(raw: z.input<typeof sendSchema>): Promise<Outcome> {
  const parsed = sendSchema.safeParse(raw);
  if (!parsed.success) return failure(errors.invalid);
  const { worldSlug, input } = parsed.data;
  const world = await getWorldContext(worldSlug);
  // En «Ver como…» el GM mira, no manda
  if (!world || world.myRole === "gm") return failure(errors.send);
  const participationId = await getCombatParticipation(world);
  if (!participationId) return failure(errors.send);
  const { kind, ...payload } = input;
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("send_combat_input", {
    p_participation_id: participationId,
    p_kind: kind,
    p_payload: payload as Json,
  });
  return error ? failure(errors.send) : { ok: true };
}
