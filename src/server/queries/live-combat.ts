import "server-only";
import { z } from "zod";
import { toLibrary } from "@/lib/bestiary/schema";
import type { Library, Saved } from "@/lib/bestiary/types";
import { combatantFromSheet } from "@/lib/combat/from-sheet";
import type { CombatStatMap } from "@/lib/combat/stat-map";
import type { FighterInput } from "@/lib/live-combat/fight";
import { fromSheet } from "@/lib/live-combat/from-app";
import type { InboxRow } from "@/lib/live-combat/inputs";
import type { PlayerView } from "@/lib/live-combat/player-view";
import { closedSchema, fightSchema } from "@/lib/live-combat/schema";
import type { Fight, Summary, SummaryNote } from "@/lib/live-combat/types";
import type { SheetAbility } from "@/lib/sheets/abilities";
import { resolveSheetEffects } from "@/lib/sheets/effects";
import { readOrThrow } from "@/server/read";
import { createSupabaseServerClient } from "@/server/supabase";
import { getSheetAbilities } from "./abilities";
import { getBestiary } from "./bestiary";
import { getCombatRoster, getWorldCombatSettings, type RosterEntry } from "./combat";
import { getRoomFight, type RoomFight } from "./dungeon-fight";
import { getSheetEffects } from "./effects";
import { getSheetInventory } from "./inventory";
import { getSheet, getSheetLockedVariables } from "./sheets";
import { getViewAs } from "./view-as";
import type { WorldContext } from "./worlds";

// Combate en vivo. El GM lee la pelea entera (`live_combats`, solo suya por RLS). Un jugador lee UNA fila: la de su
// personaje en `live_combat_views`, que ya viene recortada; nunca se arma acá a partir de la pelea.

export type PartyMember = {
  participationId: string;
  sheetId: string;
  /** Sin jugador es un personaje que el GM preparó: no entra solo, y los jugadores no ven nada de él. */
  hasPlayer: boolean;
  fighter: FighterInput;
  /** El GM todavía no le cargó la vida. */
  noHp: boolean;
};

/** Una ficha como alguien que pelea; null si no existe o no es de este mundo. Solo para el GM. */
export async function readFighter(
  worldId: string,
  sheetId: string,
  map: CombatStatMap,
  pj: string | null,
): Promise<{ fighter: FighterInput; noHp: boolean } | null> {
  const [sheet, locked, inventory, effects, list] = await Promise.all([
    getSheet(sheetId),
    getSheetLockedVariables(sheetId, pj ?? undefined),
    getSheetInventory(sheetId),
    getSheetEffects(sheetId),
    getSheetAbilities(sheetId),
  ]);
  if (!sheet || sheet.worldId !== worldId) return null;
  // (el GM recibe siempre las completas; el resumen de un compañero no trae los costos)
  const abilities = (list?.abilities ?? []).filter((one): one is SheetAbility => "costs" in one);
  const { variables, diceBonus } = resolveSheetEffects(
    sheet.fields,
    [],
    effects,
    inventory?.items ?? [],
    abilities.map(({ id, isActive }) => ({ id, isActive })),
  );
  const combatant = combatantFromSheet({ id: "", side: 0, sheet, variables, diceBonus, map });
  return {
    fighter: fromSheet({ combatant, fields: sheet.fields, abilities, map, locked, pj }),
    noHp: combatant.hpMax <= 0,
  };
}

/** Los personajes de la partida con su ficha. */
export async function getParty(world: WorldContext, map: CombatStatMap): Promise<PartyMember[]> {
  const playthrough = world.currentPlaythrough;
  if (!playthrough) return [];
  const supabase = await createSupabaseServerClient();
  const rows = await readOrThrow(
    supabase
      .from("participations")
      .select(
        "id, characters ( name, player_user_id ), character_sheets!character_sheets_participation_id_world_id_fkey ( id, kind )",
      )
      .eq("world_id", world.id)
      .eq("playthrough_id", playthrough.id)
      .eq("status", "active"),
    "getParty",
  );
  const party = await Promise.all(
    (rows ?? []).map(async (row): Promise<PartyMember | null> => {
      const sheet = row.character_sheets.find((one) => one.kind === "character");
      if (!sheet) return null;
      const hasPlayer = !!row.characters?.player_user_id;
      const read = await readFighter(world.id, sheet.id, map, hasPlayer ? row.id : null);
      return (
        read && {
          participationId: row.id,
          sheetId: sheet.id,
          hasPlayer,
          fighter: { ...read.fighter, side: "party" },
          noHp: read.noHp,
        }
      );
    }),
  );
  return party
    .filter((one) => one !== null)
    .sort(
      (a, b) =>
        Number(b.hasPlayer) - Number(a.hasPlayer) || a.fighter.name.localeCompare(b.fighter.name),
    );
}

export type CombatRead = {
  id: string;
  version: number;
  fight: Fight;
  /** Los cambios que se pueden deshacer, del más viejo al más nuevo. */
  undos: string[];
};

/** La pelea abierta de la partida (en curso o recién terminada). */
export async function getOpenCombat(playthroughId: string): Promise<CombatRead | null> {
  const supabase = await createSupabaseServerClient();
  const row = await readOrThrow(
    supabase
      .from("live_combats")
      .select("id, version, state, live_combat_undos ( id, label )")
      .eq("playthrough_id", playthroughId)
      .neq("status", "closed")
      .order("id", { referencedTable: "live_combat_undos" })
      .maybeSingle(),
    "getOpenCombat",
  );
  if (!row) return null;
  return {
    id: row.id,
    version: row.version,
    fight: fightSchema.parse(row.state),
    undos: row.live_combat_undos.map((one) => one.label),
  };
}

export async function getInbox(playthroughId: string): Promise<InboxRow[]> {
  const supabase = await createSupabaseServerClient();
  const rows = await readOrThrow(
    supabase
      .from("live_combat_inputs")
      .select("id, participation_id, kind, payload")
      .eq("playthrough_id", playthroughId)
      .order("created_at")
      .order("id"),
    "getInbox",
  );
  return (rows ?? []).map(({ id, participation_id, kind, payload }) => ({
    id,
    participationId: participation_id,
    kind,
    payload,
  }));
}

type Bar = { now: number; cap: number | null };
export type SheetNumbers = { hp?: Bar; mana?: Bar };

/** La vida y el maná que dicen ahora las fichas de los personajes: pudieron cambiar desde la ficha misma. */
export async function getSheetNumbers(
  playthroughId: string,
  map: CombatStatMap,
): Promise<Record<string, SheetNumbers>> {
  const supabase = await createSupabaseServerClient();
  const rows = await readOrThrow(
    supabase
      .from("sheet_fields")
      .select(
        "key, value, formula, character_sheets!inner ( kind, participations!character_sheets_participation_id_world_id_fkey!inner ( id, playthrough_id ) )",
      )
      .in("key", [map.hp, map.mana])
      .eq("kind", "resource")
      .eq("character_sheets.kind", "character")
      .eq("character_sheets.participations.playthrough_id", playthroughId),
    "getSheetNumbers",
  );
  const numbers: Record<string, SheetNumbers> = {};
  for (const { key, value, formula, character_sheets: sheet } of rows ?? []) {
    const current = z
      .object({ current: z.number(), max: z.number().nullish().catch(null) })
      .safeParse(value);
    const pj = sheet.participations?.id;
    if (!current.success || !pj) continue;
    const whole = (amount: number) => Math.max(0, Math.round(amount));
    const bar: Bar = {
      now: whole(current.data.current),
      // La base no deja pasar del máximo escrito, aunque un efecto lo suba en la app
      cap:
        formula === null && typeof current.data.max === "number" ? whole(current.data.max) : null,
    };
    numbers[pj] = { ...numbers[pj], [key === map.hp ? "hp" : "mana"]: bar };
  }
  return numbers;
}

export type PastFight = { enemies: string[]; rounds: number; notes: SummaryNote[] };
/** Las últimas peleas terminadas de la partida y los estados que siguen de la última. */
export async function getPastFights(
  playthroughId: string,
): Promise<{ last: PastFight | null; lasting: Summary["lasting"] }> {
  const supabase = await createSupabaseServerClient();
  const row = await readOrThrow(
    supabase
      .from("live_combats")
      .select("state")
      .eq("playthrough_id", playthroughId)
      .eq("status", "closed")
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
    "getPastFights",
  );
  const parsed = closedSchema.safeParse(row?.state);
  if (!parsed.success) return { last: null, lasting: [] };
  const { enemies, rounds, rested, lasting, notes = [] } = parsed.data.summary;
  return {
    last: { enemies: enemies.map((one) => one.name), rounds, notes },
    lasting: rested ? [] : lasting,
  };
}

export type CombatDesk = {
  playthrough: { id: string; name: string };
  combat: CombatRead | null;
  party: PartyMember[];
  past: Awaited<ReturnType<typeof getPastFights>>;
  lib: Library;
  saved: Saved;
  /** Mini-fichas de esta partida y modelos del catálogo. */
  roster: RosterEntry[];
  /** La sala de mazmorra desde la que se vino a pelear. */
  room: RoomFight | null;
};

/** Todo lo que necesita la pantalla del GM. null: no hay partida actual. `roomId`: la sala de mazmorra a pelear. */
export async function getCombatDesk(
  world: WorldContext,
  roomId: string | null = null,
): Promise<CombatDesk | null> {
  const playthrough = world.currentPlaythrough;
  if (!playthrough) return null;
  const settings = await getWorldCombatSettings(world.id);
  const [combat, party, past, bestiary, roster] = await Promise.all([
    getOpenCombat(playthrough.id),
    getParty(world, settings.statMap),
    getPastFights(playthrough.id),
    getBestiary(world.id),
    getCombatRoster(world.id),
  ]);
  const lib = toLibrary(bestiary.pieces);
  return {
    playthrough: { id: playthrough.id, name: playthrough.name },
    combat,
    party,
    past,
    lib,
    saved: bestiary.saved,
    roster: roster.filter(
      (one) => one.kind === "model" || (one.kind === "mini" && one.group === playthrough.name),
    ),
    room: roomId ? await getRoomFight(world.id, playthrough.id, roomId, lib) : null,
  };
}

// ── El jugador ───────────────────────────────────────────────────────────────────────────────────────────────────

/** Desde qué personaje se mira: el activo del jugador, o el de «Ver como…» del GM. */
export async function getCombatParticipation(world: WorldContext): Promise<string | null> {
  if (world.myRole === "gm") return (await getViewAs(world))?.id ?? null;
  return world.activeParticipationId ?? world.myParticipations[0]?.id ?? null;
}

export type PlayerCombat = {
  view: PlayerView;
  /** Lo que mandó y la pantalla del GM todavía no leyó. */
  waiting: string[];
};

export async function getPlayerCombat(participationId: string): Promise<PlayerCombat> {
  const supabase = await createSupabaseServerClient();
  const [row, inputs] = await Promise.all([
    readOrThrow(
      supabase
        .from("live_combat_views")
        .select("view")
        .eq("participation_id", participationId)
        .maybeSingle(),
      "getPlayerCombat",
    ),
    readOrThrow(
      supabase.from("live_combat_inputs").select("kind").eq("participation_id", participationId),
      "getPlayerCombat:inputs",
    ),
  ]);
  return {
    // La arma y la guarda el servidor (player-view.ts): la forma es la suya
    view: (row?.view as PlayerView | undefined) ?? { state: "none" },
    waiting: (inputs ?? []).map((one) => one.kind),
  };
}
