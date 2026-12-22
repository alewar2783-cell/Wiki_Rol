"use server";

import { refresh } from "next/cache";
import { es } from "@/i18n/es";
import { freeName } from "@/lib/template-files/format";
import { BASE_TEMPLATES, baseContent } from "@/lib/templates/base";
import { getViewAs } from "@/server/queries/view-as";
import { getWorldContext } from "@/server/queries/worlds";
import { createSupabaseServerClient } from "@/server/supabase";

const errors = es.pageTemplates.errors;
const REPEATED = "23505";

/**
 * «Empezar con la base»: suma las plantillas de fábrica que le falten al mundo. La que ya está (por su clave, aunque el GM
 * la haya cambiado) no se toca; un nombre ocupado entra como «Lugar (2)», y la habitual de cada tipo no cambia.
 * Cada una se crea por separado: si algo se corta, volver a tocar el botón suma el resto.
 */
export async function loadTemplateBase(
  worldSlug: string,
): Promise<{ error: string | null; added: number }> {
  const failed = (error: string, added = 0) => ({ error, added });
  if (typeof worldSlug !== "string" || worldSlug.length === 0 || worldSlug.length > 200)
    return failed(errors.notAllowed);
  const world = await getWorldContext(worldSlug);
  if (!world || world.myRole !== "gm" || (await getViewAs(world))) return failed(errors.notAllowed);

  const supabase = await createSupabaseServerClient();
  const { data: live, error } = await supabase
    .from("templates")
    .select("name, base_key")
    .eq("world_id", world.id);
  if (error) return failed(errors.generic);
  const names = live.map((template) => template.name);
  const loaded = new Set(live.map((template) => template.base_key));

  let added = 0;
  for (const template of BASE_TEMPLATES) {
    if (loaded.has(template.key)) continue;
    const name = freeName(template.name, names);
    const { error: createError } = await supabase.rpc("create_page_template", {
      p_world_id: world.id,
      p_name: name,
      p_kind: template.kind,
      p_content: baseContent(template),
      p_description: template.description,
      p_icon: template.icon,
      p_base_key: template.key,
    });
    // Repetida: otro clic la cargó recién
    if (createError?.code === REPEATED) continue;
    if (createError) {
      refresh();
      return failed(
        createError.code === "54000"
          ? errors.limit
          : createError.code === "42501"
            ? errors.notAllowed
            : errors.generic,
        added,
      );
    }
    names.push(name);
    added += 1;
  }
  refresh();
  return { error: null, added };
}
