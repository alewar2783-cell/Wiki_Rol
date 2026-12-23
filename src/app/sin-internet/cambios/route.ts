import { unstable_rethrow } from "next/navigation";
import type { NextRequest } from "next/server";
import { z } from "zod";
import { getOfflineAccount } from "@/server/queries/offline";
import { receiveSheetChanges } from "@/server/queries/offline-send";

// Recibe los cambios de UNA ficha hechos sin conexión, ya confirmados por el jugador (T6c, NFR-04c), y responde por cada uno:
// `applied`, `changed` (en la web dice otra cosa), `confirm` (usarla deja algo bajo 0) o `failed`, sin decir nunca por qué. 401 = sin sesión. 503 = no se pudo
// averiguar: se repite más tarde, y lo que ya se aplicó no se aplica de nuevo.

const headers = { "cache-control": "private, no-store", "x-content-type-options": "nosniff" };

// La forma general: qué se puede cambiar, y con qué valores, lo deciden las funciones de siempre en la base
const body = z.object({
  account: z.uuid(),
  sheet: z.uuid(),
  changes: z
    .array(
      z.object({
        id: z.uuid(),
        do: z.enum([
          "field",
          "item",
          "add-item",
          "delete-item",
          "ability",
          "add-ability",
          "delete-ability",
          "use",
        ]),
        target: z.uuid().optional(),
        part: z.string().min(1).max(40).optional(),
        name: z.string().max(200).optional(),
        patch: z.record(z.string(), z.json()).optional(),
        delta: z.number().optional(),
        value: z.json().optional(),
        seen: z.json().optional(),
        maxes: z.record(z.string(), z.number()).optional(),
        confirm: z.boolean().optional(),
      }),
    )
    .min(1)
    .max(500),
});

/** Un pedido que no se entiende tampoco se puede aplicar: sin respuesta, el dispositivo lo repetiría para siempre. */
const ids = z.object({ account: z.uuid(), changes: z.array(z.object({ id: z.string() })) });

export async function POST(request: NextRequest) {
  try {
    const account = await getOfflineAccount();
    if (!account) return new Response(null, { status: 401, headers });
    const sent: unknown = await request.json().catch(() => null);
    const parsed = body.safeParse(sent);
    if (!parsed.success) {
      const unread = ids.safeParse(sent);
      if (!unread.success) return new Response(null, { status: 400, headers });
      const results = unread.data.changes.map(({ id }) => ({ id, result: "failed" }));
      return Response.json({ account, results }, { headers });
    }
    // Los hizo otra cuenta: no se aplica nada, y la respuesta dice de quién es la sesión
    const results =
      parsed.data.account === account
        ? await receiveSheetChanges(parsed.data.sheet, parsed.data.changes)
        : [];
    return Response.json({ account, results }, { headers });
  } catch (error) {
    unstable_rethrow(error);
    return new Response(null, { status: 503, headers });
  }
}
