import { unstable_rethrow } from "next/navigation";
import type { NextRequest } from "next/server";
import { z } from "zod";
import { CHECK_BATCH, MAX_COPIES } from "@/lib/offline/policy";
import { checkCopies, getOfflineAccount, lostPages } from "@/server/queries/offline";

// ¿Siguen valiendo las copias guardadas en este dispositivo? (T4). Recibe id y versión de cada una y responde cuáles valen,
// cuáles cambiaron y cuáles ya no están; o solo los ids (`pages`), y responde cuáles ya no están, que es barato. «Oculta» y «no existe» son la misma respuesta. No escribe nada.

const headers = { "cache-control": "private, no-store", "x-content-type-options": "nosniff" };

const body = z.union([
  z.object({
    copies: z
      .array(z.object({ id: z.uuid(), version: z.string().min(1).max(64) }))
      .max(CHECK_BATCH),
  }),
  z.object({ pages: z.array(z.uuid()).max(MAX_COPIES) }),
]);

export async function POST(request: NextRequest) {
  try {
    const account = await getOfflineAccount();
    if (!account) return new Response(null, { status: 401, headers });
    const parsed = body.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return new Response(null, { status: 400, headers });
    const { data } = parsed;
    const answer =
      "pages" in data
        ? { account, gone: await lostPages(account, data.pages) }
        : await checkCopies(account, data.copies);
    return Response.json(answer, { headers });
  } catch (error) {
    unstable_rethrow(error);
    return new Response(null, { status: 503, headers });
  }
}
