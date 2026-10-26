"use server";

import { cookies } from "next/headers";
import { refresh } from "next/cache";
import { z } from "zod";
import { VIEW_AS_COOKIE } from "@/server/queries/view-as";

const input = z.object({ worldId: z.uuid(), participationId: z.uuid().or(z.literal("")) });

/**
 * El GM elige "Ver como…" un personaje (o vuelve a ver como GM con un valor vacío).
 * Solo se guarda en una cookie de su navegador; la base de datos comprueba en cada lectura que
 * quien pide "ver como" es el GM de ese mundo.
 */
export async function setViewAs(formData: FormData): Promise<void> {
  const parsed = input.safeParse({
    worldId: formData.get("worldId"),
    participationId: formData.get("participationId") ?? "",
  });
  if (!parsed.success) return;
  const store = await cookies();
  if (parsed.data.participationId) {
    store.set(VIEW_AS_COOKIE, `${parsed.data.worldId}:${parsed.data.participationId}`, {
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      maxAge: 60 * 60 * 24, // un día: no conviene olvidarse puesto
    });
  } else {
    store.delete(VIEW_AS_COOKIE);
  }
  refresh();
}
