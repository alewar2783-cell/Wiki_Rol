"use server";

import { refresh, revalidatePath } from "next/cache";
import { z } from "zod";
import type { Json } from "@/lib/database.types";
import { cleanRows } from "@/lib/restore/clean";
import { FILE_PATH } from "@/lib/restore/limits";
import type {
  AdvanceResult,
  PendingRestore,
  RestoreError,
  RestoreResult,
} from "@/lib/restore/types";
import { slugify } from "@/lib/slug";
import { WORLD_ASSETS_BUCKET } from "@/server/queries/assets";
import { getPendingRestore } from "@/server/queries/restore";
import { createSupabaseServerClient } from "@/server/supabase";

// Restaurar un mundo desde su ZIP (T9). Todo lo comprueba la base: que quien llama pueda crear mundos, que el mundo sea
// el que está restaurando y que no entre nada de otro. Acá se validan los datos y se limpia el texto con formato.

const MAX_NAME = 120;
const id = z.uuid();
const table = z.string().regex(/^[a-z_]{1,60}$/);

function fail(code?: string): { ok: false; error: RestoreError } {
  if (code === "42501") return { ok: false, error: "notAllowed" };
  if (code === "55000") return { ok: false, error: "pending" };
  if (code === "54000") return { ok: false, error: "tooBig" };
  // Los topes de cada DM (A8a)
  if (code === "WC001") return { ok: false, error: "worldCap" };
  if (code === "WC002") return { ok: false, error: "noRoom" };
  // 22xxx: un dato mal escrito; 23xxx: rompe una regla de la tabla. Un ZIP que hizo la app no llega acá
  if (code && /^2[23]/.test(code)) return { ok: false, error: "invalid" };
  return { ok: false, error: "generic" };
}

/** Por dónde quedó la restauración de quien llama. */
export async function getMyRestore(): Promise<PendingRestore | null> {
  return getPendingRestore();
}

const startInput = z.object({
  name: z.string().trim().min(1).max(200),
  source: z.string().regex(/^[0-9a-f]{64}$/),
  expected: z.record(table, z.number().int().min(0)),
});

export async function startRestore(
  raw: z.input<typeof startInput>,
): Promise<RestoreResult<{ worldId: string }>> {
  const parsed = startInput.safeParse(raw);
  if (!parsed.success) return fail("22023");
  const { source, expected } = parsed.data;
  const name = parsed.data.name.slice(0, MAX_NAME).trim();
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("start_world_restore", {
    p_name: name,
    p_slug: slugify(name) || "mundo",
    p_source: source,
    p_expected: expected,
  });
  if (error) return fail(error.code);
  const started = z.object({ world_id: id }).safeParse(data);
  return started.success ? { ok: true, worldId: started.data.world_id } : fail();
}

const rowsInput = z.object({
  worldId: id,
  table,
  offset: z.coerce.number().int().min(0),
  rows: z
    .string()
    .transform((text, context): unknown => {
      try {
        return JSON.parse(text);
      } catch {
        context.addIssue({ code: "custom", message: "JSON" });
        return z.NEVER;
      }
    })
    .pipe(z.array(z.record(z.string(), z.unknown())).min(1).max(1000)),
});

/** Una tanda de filas. Van como texto en un formulario: así una tanda ancha no se agranda por el camino. */
export async function sendRestoreRows(
  formData: FormData,
): Promise<RestoreResult<{ loaded: number }>> {
  const parsed = rowsInput.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return fail("22023");
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("restore_world_rows", {
    p_world_id: parsed.data.worldId,
    p_table: parsed.data.table,
    p_offset: parsed.data.offset,
    p_rows: cleanRows(parsed.data.table, parsed.data.rows).rows as unknown as Json,
  });
  return error ? fail(error.code) : { ok: true, loaded: data };
}

const uploadInput = z.object({
  worldId: id,
  paths: z.array(z.string().regex(FILE_PATH)).min(1).max(40),
});

/** Direcciones para subir archivos derecho al almacenamiento (por acá no entran los grandes). */
export async function restoreUploadUrls(
  worldId: string,
  paths: string[],
): Promise<RestoreResult<{ urls: Record<string, string | null> }>> {
  const parsed = uploadInput.safeParse({ worldId, paths });
  if (!parsed.success || !parsed.data.paths.every((path) => path.startsWith(`${worldId}/`))) {
    return fail("22023");
  }
  const supabase = await createSupabaseServerClient();
  const bucket = supabase.storage.from(WORLD_ASSETS_BUCKET);
  const signed = await Promise.all(
    parsed.data.paths.map(async (path) => {
      const { data, error } = await bucket.createSignedUploadUrl(path);
      if (data) return [path, data.signedUrl] as const;
      // Ya está: quedó de antes de que se cortara
      if (error.message.includes("already exists")) return [path, null] as const;
      return null;
    }),
  );
  if (signed.some((one) => one === null)) {
    const { data: fits } = await supabase.rpc("world_has_room", {
      p_world_id: parsed.data.worldId,
      p_bytes: 1,
    });
    return fail(fits === false ? "WC002" : "42501");
  }
  return { ok: true, urls: Object.fromEntries(signed.filter((one) => one !== null)) };
}

const counts = z.record(z.string(), z.number());
const advanced = z.object({
  done: z.boolean(),
  step: z.number(),
  steps: z.number(),
  slug: z.string().optional(),
  report: z
    .object({
      removed: counts.default({}),
      emptied: counts.default({}),
      hidden: z.number().default(0),
      missing_files: z.number().default(0),
    })
    .optional(),
});

/** Un paso de la comprobación final. En el último, el mundo aparece. */
export async function advanceRestore(worldId: string): Promise<AdvanceResult> {
  if (!id.safeParse(worldId).success) return fail("22023");
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("advance_world_restore", { p_world_id: worldId });
  if (error) return fail(error.code);
  const parsed = advanced.safeParse(data);
  if (!parsed.success) return fail();
  const { done, step, steps, slug, report } = parsed.data;
  if (!done) return { ok: true, step, steps, done: null };
  if (!slug || !report) return fail();
  const { removed, emptied, hidden, missing_files: missingFiles } = report;
  return {
    ok: true,
    step,
    steps,
    done: { slug, report: { removed, emptied, hidden, missingFiles } },
  };
}

/** Todo lo que hay en la carpeta de un mundo, también en las de adentro. */
async function filesIn(
  bucket: ReturnType<Awaited<ReturnType<typeof createSupabaseServerClient>>["storage"]["from"]>,
  folder: string,
): Promise<string[]> {
  const found: string[] = [];
  for (let offset = 0; ; offset += 1000) {
    const { data, error } = await bucket.list(folder, { limit: 1000, offset });
    if (error) throw error;
    for (const one of data) {
      const path = `${folder}/${one.name}`;
      // Una carpeta no tiene id
      if (one.id === null) found.push(...(await filesIn(bucket, path)));
      else found.push(path);
    }
    if (data.length < 1000) return found;
  }
}

/** Descarta la restauración sin terminar: borra sus archivos y todo lo cargado. */
export async function discardRestore(): Promise<RestoreResult<object>> {
  const pending = await getPendingRestore();
  if (!pending) return { ok: true };
  const supabase = await createSupabaseServerClient();
  const bucket = supabase.storage.from(WORLD_ASSETS_BUCKET);
  try {
    // Antes que las filas: después de descartar, la base ya no deja tocar esa carpeta
    const files = await filesIn(bucket, pending.worldId);
    for (let i = 0; i < files.length; i += 1000) {
      const { error } = await bucket.remove(files.slice(i, i + 1000));
      if (error) return fail();
    }
  } catch {
    return fail();
  }
  const { error } = await supabase.rpc("discard_world_restore", { p_world_id: pending.worldId });
  if (error) return fail(error.code);
  revalidatePath("/panel");
  refresh();
  return { ok: true };
}
