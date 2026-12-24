"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { es } from "@/i18n/es";
import { esUsage } from "@/i18n/usage";
import type { FormState } from "@/server/actions/worlds";
import { createSupabaseServerClient } from "@/server/supabase";

const t = es.creators.errors;
const emailInput = z.string().trim().toLowerCase().max(254).pipe(z.email());

/** Habilita a una persona, por su email, a crear mundos (solo el administrador: lo garantiza RLS). */
export async function allowWorldCreator(
  _previous: FormState,
  formData: FormData,
): Promise<FormState> {
  const email = emailInput.safeParse(formData.get("email"));
  if (!email.success) return { error: t.badEmail };
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.from("world_creators").insert({ email: email.data });
  if (error) return { error: error.code === "23505" ? t.taken : t.generic };
  refresh();
  return { error: null, done: email.data };
}

const limitsInput = z.object({
  id: z.uuid(),
  maxWorlds: z.coerce.number().int().min(0).max(100),
  maxMb: z.coerce.number().int().min(0).max(1024),
});

/** Cambia el tope de mundos y de archivos de un invitado (A8a). Bajarlo no borra nada. */
export async function setCreatorLimits(
  _previous: FormState,
  formData: FormData,
): Promise<FormState> {
  const input = limitsInput.safeParse(Object.fromEntries(formData));
  if (!input.success) return { error: esUsage.admin.badLimits };
  const { id, maxWorlds, maxMb } = input.data;
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("world_creators")
    .update({ max_worlds: maxWorlds, max_bytes: maxMb * 1024 ** 2 })
    .eq("id", id)
    .select("id");
  // RLS devuelve cero filas, no un error, a quien no administra
  if (error || data.length === 0) return { error: t.generic };
  refresh();
  return { error: null, done: id };
}

/** La saca de la lista: conserva sus mundos, pero no crea más. */
export async function removeWorldCreator(formData: FormData): Promise<void> {
  const id = z.uuid().safeParse(formData.get("id"));
  if (!id.success) return;
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.from("world_creators").delete().eq("id", id.data);
  if (error) throw new Error(`removeWorldCreator: ${error.code}`);
  refresh();
}
