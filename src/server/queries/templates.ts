import "server-only";
import { z } from "zod";
import { isTemplateKind, type TemplateKind } from "@/lib/templates/kinds";
import { readOrThrow } from "@/server/read";
import { createSupabaseServerClient } from "@/server/supabase";

/** Una plantilla de página (TPL-01). Solo las ve el GM: para los demás la lista llega vacía. */
export type TemplateOption = {
  id: string;
  name: string;
  icon: string | null;
  /** La colección para la que se hizo (si se guardó desde una entrada). */
  collectionId: string | null;
  kind: TemplateKind;
  /** La que usa el menú «Tarjeta» para su tipo. */
  isDefault: boolean;
};

export async function getTemplates(worldId: string): Promise<TemplateOption[]> {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase
    .from("templates")
    .select("id, name, icon, collection_id, kind, is_default")
    .eq("world_id", worldId)
    .order("name");
  return (data ?? []).map((row) => ({
    id: row.id,
    name: row.name,
    icon: row.icon,
    collectionId: row.collection_id,
    kind: isTemplateKind(row.kind) ? row.kind : "other",
    isDefault: row.is_default,
  }));
}

const kind = z.custom<TemplateKind>(isTemplateKind).catch("other");
const summarySchema = z.array(
  z.object({
    id: z.string(),
    name: z.string(),
    icon: z.string().nullable(),
    collectionId: z.string().nullable(),
    kind,
    isDefault: z.boolean(),
    description: z.string(),
    fields: z.number(),
    sections: z.number(),
    /** Páginas que salieron de ella (sin la papelera). */
    uses: z.number(),
    hasDraft: z.boolean(),
  }),
);
const fillSchema = z.array(
  z.object({ templateId: z.string(), batchId: z.string(), pages: z.number() }),
);
export type TemplateSummary = z.infer<typeof summarySchema>[number] & {
  /** La última vez que se agregaron datos a sus páginas, si todavía se puede deshacer. */
  lastFill: { batchId: string; pages: number } | null;
};

/** Las plantillas con su resumen, para Ajustes. Lee su contenido: no va en el marco del mundo, que se pide en cada pantalla. */
export async function getTemplateSummaries(worldId: string): Promise<TemplateSummary[]> {
  const supabase = await createSupabaseServerClient();
  const [data, filled] = await Promise.all([
    readOrThrow(
      supabase.rpc("get_page_templates", { p_world_id: worldId }),
      "getTemplateSummaries",
    ),
    readOrThrow(supabase.rpc("get_template_fills", { p_world_id: worldId }), "getTemplateFills"),
  ]);
  const fills = fillSchema.parse(filled ?? []);
  return summarySchema.parse(data ?? []).map((template) => {
    const fill = fills.find((one) => one.templateId === template.id);
    return { ...template, lastFill: fill ? { batchId: fill.batchId, pages: fill.pages } : null };
  });
}

/** De qué plantilla es un borrador, o null si esa página no lo es (o no sos el GM: la misma respuesta). */
export async function getTemplateDraft(
  pageId: string,
): Promise<{ templateId: string; name: string } | null> {
  const supabase = await createSupabaseServerClient();
  const data = await readOrThrow(
    supabase.rpc("get_template_draft", { p_page_id: pageId }),
    "getTemplateDraft",
  );
  return z.object({ templateId: z.string(), name: z.string() }).nullable().parse(data);
}

/** La plantilla por defecto de las entradas nuevas de una colección (TPL-04), si tiene. */
export async function getDefaultTemplateId(collectionId: string): Promise<string | null> {
  const supabase = await createSupabaseServerClient();
  // Por una función de la base (solo GM): la columna no se lee desde afuera
  const { data } = await supabase.rpc("get_default_template_id", {
    p_collection_id: collectionId,
  });
  return data ?? null;
}
