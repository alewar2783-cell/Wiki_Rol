"use server";

import { cookies } from "next/headers";
import { refresh } from "next/cache";
import { z } from "zod";
import { ALL_PLAYTHROUGHS_COOKIE } from "@/server/queries/playthrough-scope";

const input = z.object({ worldId: z.uuid(), all: z.enum(["1", "0"]) });

/**
 * Enciende o apaga «Todas las partidas» (filtro de vista del GM). Solo guarda una cookie de su navegador:
 * no cambia permisos, así que no hace falta nada más que la forma del dato.
 */
export async function setAllPlaythroughs(formData: FormData): Promise<void> {
  const parsed = input.safeParse({ worldId: formData.get("worldId"), all: formData.get("all") });
  if (!parsed.success) return;
  const store = await cookies();
  if (parsed.data.all === "1") {
    store.set(ALL_PLAYTHROUGHS_COOKIE, parsed.data.worldId, {
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      maxAge: 60 * 60 * 24 * 30,
    });
  } else {
    store.delete(ALL_PLAYTHROUGHS_COOKIE);
  }
  refresh();
}
