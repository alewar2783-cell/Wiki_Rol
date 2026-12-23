"use server";

import { z } from "zod";
import { floorToShow, partyFloorOf, type FollowRead } from "@/lib/dungeons/player-live";
import { getPlayerDungeon } from "@/server/queries/dungeon-player";
import { getWorldContext } from "@/server/queries/worlds";

// Volver a pedir lo que ve un jugador de una mazmorra (mazmorras, etapa 3): lo usa el tiempo real (cada aviso, el
// foco y la reconexión) y el cambio de piso. Solo LEE, bajo las reglas de la base. La partida se resuelve SIEMPRE en
// el servidor (la participación activa del jugador, o la de «Ver como…» del GM): la entrada nunca la trae.

const input = z.object({
  worldSlug: z.string().min(1).max(100),
  dungeonId: z.uuid(),
  floorId: z.uuid().nullish(),
  lastPartyFloorId: z.uuid().nullish(),
});

/**
 * La vista de jugador de una mazmorra y piso. Ante cualquier fallo (entrada inválida, mundo no resuelto, excepción)
 * devuelve `failed`: el cliente que ya tenía una vista debe CONSERVARLA (un fallo no es «se ocultó todo»). `none` sí
 * significa «ya no hay nada visible para ti».
 *
 * Sigue al grupo: sin piso pedido, la base devuelve el del grupo (si su sala se ve). Si cambió respecto de
 * `lastPartyFloorId` se muestra ese; si no, el pedido. Cuesta una lectura más solo a quien mira otro piso.
 */
export async function fetchPlayerDungeon(request: {
  worldSlug: string;
  dungeonId: string;
  floorId?: string | null;
  lastPartyFloorId?: string | null | undefined;
}): Promise<FollowRead> {
  const parsed = input.safeParse(request);
  if (!parsed.success) return { status: "failed" };
  try {
    const world = await getWorldContext(parsed.data.worldSlug);
    if (!world) return { status: "failed" };
    const { dungeonId, floorId, lastPartyFloorId } = parsed.data;
    const first = await getPlayerDungeon(world, dungeonId, null);
    if (first.status !== "ok") return first;
    const partyFloorId = partyFloorOf(first.data);
    const show = floorToShow(floorId ?? null, partyFloorId, lastPartyFloorId);
    if (show === null || show === first.data.floorId) return { ...first, partyFloorId };
    const read = await getPlayerDungeon(world, dungeonId, show);
    return read.status === "ok" ? { ...read, partyFloorId } : read;
  } catch {
    return { status: "failed" };
  }
}
