import { unstable_rethrow } from "next/navigation";
import type { NextRequest } from "next/server";
import { z } from "zod";
import { MAX_UNSENT_CHARS } from "@/lib/offline/unsent";
import { getOfflineAccount } from "@/server/queries/offline";
import { receiveJournalSend } from "@/server/queries/offline-send";

// Recibe UNA cosa escrita en el diario sin conexión (T6b, NFR-04c). `saved: true` = quedó guardada (ahora o en un intento
// anterior con el mismo id) y el dispositivo la saca de su lista. `saved: false` = no se puede guardar: queda en el
// dispositivo para copiarla. 401 = sin sesión. 503 = no se pudo averiguar: se repite más tarde.

const headers = { "cache-control": "private, no-store", "x-content-type-options": "nosniff" };

const body = z.object({
  account: z.uuid(),
  id: z.uuid(),
  participation: z.uuid(),
  at: z.iso.datetime(),
  stamp: z.string().regex(/^\d{1,2}\/\d{1,2} \d{2}:\d{2}$/),
  title: z.string().trim().min(1).max(200),
  chapter: z.uuid().nullable(),
  block: z.object({ id: z.uuid(), seen: z.iso.datetime({ offset: true }) }).nullable(),
  text: z.string().trim().min(1).max(MAX_UNSENT_CHARS),
});

export async function POST(request: NextRequest) {
  try {
    const account = await getOfflineAccount();
    if (!account) return new Response(null, { status: 401, headers });
    const parsed = body.safeParse(await request.json().catch(() => null));
    // Lo escribió otra cuenta: no se guarda nada, y la respuesta dice de quién es la sesión
    const saved =
      parsed.success && parsed.data.account === account && (await receiveJournalSend(parsed.data));
    return Response.json({ account, saved }, { headers });
  } catch (error) {
    unstable_rethrow(error);
    return new Response(null, { status: 503, headers });
  }
}
