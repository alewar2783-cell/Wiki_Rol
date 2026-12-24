import { unstable_rethrow } from "next/navigation";
import type { NextRequest } from "next/server";
import { z } from "zod";
import { modifierSchema } from "@/lib/dice/modifier-schema";
import { getOfflineAccount } from "@/server/queries/offline";
import { receiveOfflineRoll } from "@/server/queries/offline-send";

// Recibe tiradas hechas sin conexión (T6d, NFR-04c). `saved`: los ids de las que quedaron en el registro (ahora o en un intento
// anterior), que el dispositivo saca de su lista. De las demás no dice por qué no. 401 = sin sesión. 503 = no se pudo
// averiguar: se repiten más tarde.

const headers = { "cache-control": "private, no-store", "x-content-type-options": "nosniff" };

const body = z.object({ account: z.uuid(), rolls: z.array(z.unknown()).min(1).max(100) });
/** La forma. Si la fórmula, los dados y la hora valen lo decide la base. */
const roll = z.object({
  id: z.uuid(),
  participation: z.uuid(),
  at: z.iso.datetime(),
  label: z.string().trim().max(100),
  formula: z.string().trim().min(1).max(500),
  expression: z.string().trim().min(1).max(500),
  modifiers: z.array(modifierSchema).max(10),
  dice: z.array(z.array(z.number().int()).max(100)).max(500),
  visibility: z.enum(["all", "private"]),
});

export async function POST(request: NextRequest) {
  try {
    const account = await getOfflineAccount();
    if (!account) return new Response(null, { status: 401, headers });
    const sent = body.safeParse(await request.json().catch(() => null));
    if (!sent.success) return new Response(null, { status: 400, headers });
    const saved: string[] = [];
    // Las tiró otra cuenta: no se guarda ninguna, y la respuesta dice de quién es la sesión
    if (sent.data.account === account)
      for (const one of sent.data.rolls) {
        const parsed = roll.safeParse(one);
        if (parsed.success && (await receiveOfflineRoll(parsed.data))) saved.push(parsed.data.id);
      }
    return Response.json({ account, saved }, { headers });
  } catch (error) {
    unstable_rethrow(error);
    return new Response(null, { status: 503, headers });
  }
}
