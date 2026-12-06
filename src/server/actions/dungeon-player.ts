"use server";

import { z } from "zod";
import type { PlayerRead } from "@/lib/dungeons/player-live";
import type { PlayerDungeon } from "@/lib/dungeons/player-types";
import { getPlayerDungeon } from "@/server/queries/dungeon-player";
import { getWorldContext } from "@/server/queries/worlds";

// Volver a pedir lo que ve un jugador de una mazmorra (mazmorras, etapa 3): lo usa el tiempo real (cada aviso, el
// foco y la reconexión) y el cambio de piso. Solo LEE, bajo las reglas de la base. La partida se resuelve SIEMPRE en
// el servidor (la participación activa del jugador, o la de «Ver como…» del GM): la entrada nunca la trae.

const input = z.object({
  worldSlug: z.string().min(1).max(100),
  dungeonId: z.uuid(),
  floorId: z.uuid().nullish(),
});

/**
 * La vista de jugador de una mazmorra y piso. Ante cualquier fallo (entrada inválida, mundo no resuelto, excepción)
 * devuelve `failed`: el cliente que ya tenía una vista debe CONSERVARLA (un fallo no es «se ocultó todo»). `none` sí
 * significa «ya no hay nada visible para ti».
 */
export async function fetchPlayerDungeon(request: {
  worldSlug: string;
  dungeonId: string;
  floorId?: string | null;
}): Promise<PlayerRead<PlayerDungeon>> {
  const parsed = input.safeParse(request);
  if (!parsed.success) return { status: "failed" };
  try {
    const world = await getWorldContext(parsed.data.worldSlug);
    if (!world) return { status: "failed" };
    return await getPlayerDungeon(world, parsed.data.dungeonId, parsed.data.floorId ?? null);
  } catch {
    return { status: "failed" };
  }
}
