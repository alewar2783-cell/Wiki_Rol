"use server";

import { z } from "zod";
import { type RolledTerm, rollFormula } from "@/engines/dice/roll";
import { parseFormula, variablesOf } from "@/engines/formula/parse";
import { es } from "@/i18n/es";
import type { Json } from "@/lib/database.types";
import { type RollEntry, type RollRow, type SessionRef, toRollEntry } from "@/lib/dice/log";
import {
  applyModifiers,
  defaultVisibility,
  modifierSchema,
  resolveVariables,
  rollVisibilities,
} from "@/lib/dice/roll-input";
import { pageVariables } from "@/lib/sheet/sheet";
import { resolveSheetEffects } from "@/lib/sheets/effects";
import { miniRollLabel } from "@/lib/sheets/minis";
import { sheetDiceNotations } from "@/lib/sheets/variables";
import { flattenBlocks, getLockedVariables, getPageBlocks } from "@/server/queries/blocks";
import { getSheetEffects } from "@/server/queries/effects";
import { getPageInfobox } from "@/server/queries/infobox";
import { getRollPortraits } from "@/server/queries/roll-portraits";
import { getActiveSession } from "@/server/queries/sessions";
import { getSheet, getSheetIdOfPage, getSheetLockedVariables } from "@/server/queries/sheets";
import { getViewAs } from "@/server/queries/view-as";
import { getWorldContext } from "@/server/queries/worlds";
import { createSupabaseServerClient } from "@/server/supabase";

// Tiradas de dados (F5.3, DICE-03..06). Aquí se prepara la fórmula (variables de la ficha y
// modificadores); los dados los tira la base de datos con azar seguro (roll_dice, DICE-05), así
// que nadie puede falsificar un resultado desde su navegador.

const rollInput = z.object({
  worldSlug: z.string().min(1).max(100),
  formula: z.string().trim().min(1).max(500),
  label: z.string().trim().max(100).optional(),
  /** La página del botón: de ahí salen los valores de @fuerza (SHEET-09). */
  sourcePageId: z.uuid().optional(),
  /** La ficha del botón: sus campos son las variables, y la tirada queda en su página. */
  sourceSheetId: z.uuid().optional(),
  modifiers: z.array(modifierSchema).max(10).default([]),
  /** Sin elegir: secreta si tira el GM, para toda la partida si tira un jugador. */
  visibility: z.enum(rollVisibilities).optional(),
  /** Repetir la tirada N veces (DICE-04). */
  repeat: z.number().int().min(1).max(10).default(1),
});

export type RollInput = z.input<typeof rollInput>;
export type RolledResult = { total: number; terms: RolledTerm[]; expression: string };
export type RollOutcome = { ok: true; rolls: RolledResult[] } | { ok: false; error: string };

const failure = (error: string): RollOutcome => ({ ok: false, error });

export async function rollDice(raw: RollInput): Promise<RollOutcome> {
  const parsed = rollInput.safeParse(raw);
  if (!parsed.success) return failure(es.dice.errors.invalid);
  const { worldSlug, formula, label, sourcePageId, sourceSheetId, modifiers, visibility, repeat } =
    parsed.data;

  const world = await getWorldContext(worldSlug);
  if (!world) return failure(es.dice.errors.notMember);
  // "Ver como…" es para mirar: el GM no tira en nombre de otro
  if (await getViewAs(world)) return failure(es.dice.errors.viewAs);

  const read = parseFormula(formula, { dice: true });
  if (!read.ok) return failure(read.error.message);

  // De qué ficha salen los valores: la del botón, o aquella cuya página de notas es la del botón
  const sheetId = sourceSheetId ?? (sourcePageId ? await getSheetIdOfPage(sourcePageId) : null);
  const sheet = sheetId ? await getSheet(sheetId) : null;
  if (sourceSheetId && !sheet) return failure(es.dice.errors.noSheet);
  const pageId = sheet?.pageId ?? sourcePageId;

  // Los valores de @fuerza: los de la ficha y la página del botón, tal como los ve quien tira
  // (🔒 incluido)
  let expression = formula;
  if (variablesOf(read.value).length > 0) {
    if (!pageId) return failure(es.dice.errors.noSheet);
    const [blocks, infobox, locked, sheetLocked, effects] = await Promise.all([
      getPageBlocks(pageId),
      getPageInfobox(pageId),
      getLockedVariables(pageId),
      sheet ? getSheetLockedVariables(sheet.id) : Promise.resolve([]),
      sheet ? getSheetEffects(sheet.id) : Promise.resolve(null),
    ]);
    // Los efectos de lo equipado cambian @fuerza y suman su bono a los dados (@dano → 1d8 + 2)
    const withEffects = sheet ? resolveSheetEffects(sheet.fields, sheetLocked, effects, []) : null;
    const variables = {
      ...pageVariables(
        flattenBlocks(blocks),
        infobox.properties.map(({ key, type, value }) => ({ key, type, value })),
        locked,
      ),
      ...(withEffects?.variables ?? {}),
    };
    const resolved = resolveVariables(
      formula,
      variables,
      sheet ? sheetDiceNotations(sheet.fields, withEffects?.diceBonus) : {},
    );
    if (!resolved.ok) return failure(resolved.error.message);
    expression = resolved.value;
  }

  const modified = applyModifiers(expression, modifiers);
  if (!modified.ok) return failure(modified.error.message);
  const check = parseFormula(modified.value, { dice: true });
  if (!check.ok) return failure(check.error.message);

  const supabase = await createSupabaseServerClient();
  const rolls: RolledResult[] = [];
  for (let time = 0; time < repeat; time += 1) {
    const { data, error } = await supabase.rpc("roll_dice", {
      p_world_id: world.id,
      p_expression: modified.value,
      p_original_formula: formula,
      // Desde una mini-ficha, la tirada dice cuál es y de quién
      p_source_label: sheet?.mini
        ? miniRollLabel(sheet.mini.name, sheet.mini.ownerCharacterName, label ?? "")
        : (label ?? ""),
      p_modifiers: modifiers as unknown as Json,
      ...(pageId ? { p_source_page_id: pageId } : {}),
      p_visibility: visibility ?? defaultVisibility(world.myRole === "gm"),
    });
    if (error) {
      if (error.message === "no_playthrough") {
        return failure(world.myRole === "gm" ? es.dice.errors.noCurrent : es.dice.errors.noActive);
      }
      return failure(error.code === "42501" ? es.dice.errors.notMember : es.dice.errors.generic);
    }
    const row = data as { expression: string; dice: number[][] };
    const result = rollFormula(row.expression, { rolled: row.dice });
    if (result.ok) rolls.push({ ...result.value, expression: row.expression });
  }
  return { ok: true, rolls };
}

export type RollLog = {
  entries: RollEntry[];
  /** Hay tiradas más antiguas que pedir ("Ver tiradas anteriores"). */
  hasMore: boolean;
  /** La partida del registro y su sesión de juego en curso (F5.4). */
  playthroughId: string | null;
  activeSession: SessionRef | null;
  /** Los retratos de los personajes que aparecen en estas tiradas, por nombre. */
  portraits: Record<string, string>;
};

const PAGE_SIZE = 50;

/**
 * El registro de tiradas de la partida (como lo ve el usuario, o como el personaje de "Ver
 * como…"), por páginas de 50: `before` pide las anteriores a esa hora (LOG-05).
 */
export async function fetchRollLog(worldSlug: string, before?: string): Promise<RollLog> {
  const empty: RollLog = {
    entries: [],
    hasMore: false,
    playthroughId: null,
    activeSession: null,
    portraits: {},
  };
  const world = await getWorldContext(worldSlug);
  if (!world) return empty;
  const viewAs = await getViewAs(world);
  const supabase = await createSupabaseServerClient();
  const beforeTime = before && !Number.isNaN(Date.parse(before)) ? before : undefined;
  const { data } = await supabase.rpc("get_roll_log", {
    p_world_id: world.id,
    p_limit: PAGE_SIZE + 1,
    ...(viewAs ? { p_as_participation: viewAs.id } : {}),
    ...(beforeTime ? { p_before: beforeTime } : {}),
  });
  const rows = (data ?? []) as RollRow[];

  // La partida del registro: la del personaje de "Ver como…", la partida en curso del GM o la
  // del personaje activo del jugador (la misma que elige get_roll_log)
  let playthroughId: string | null = null;
  if (viewAs) {
    const { data: participation } = await supabase
      .from("participations")
      .select("playthrough_id")
      .eq("id", viewAs.id)
      .maybeSingle();
    playthroughId = participation?.playthrough_id ?? null;
  } else if (world.myRole === "gm") {
    playthroughId = world.currentPlaythrough?.id ?? null;
  } else {
    playthroughId =
      world.myParticipations.find((part) => part.id === world.activeParticipationId)
        ?.playthroughId ?? null;
  }
  const entries = rows.slice(0, PAGE_SIZE).map(toRollEntry);
  const names = new Set(entries.flatMap((entry) => entry.who.character ?? []));
  const [active, portraits] = playthroughId
    ? await Promise.all([
        getActiveSession(playthroughId),
        // Un retrato que no se pudo leer no tapa el registro: queda la inicial
        names.size > 0 ? getRollPortraits(world.slug, playthroughId, names).catch(() => ({})) : {},
      ])
    : [null, {}];

  return {
    entries,
    hasMore: rows.length > PAGE_SIZE,
    playthroughId,
    activeSession: active ? { id: active.id, number: active.number, title: active.title } : null,
    portraits,
  };
}
