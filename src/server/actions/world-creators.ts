"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { es } from "@/i18n/es";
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

/** La saca de la lista: conserva sus mundos, pero no crea más. */
export async function removeWorldCreator(formData: FormData): Promise<void> {
  const id = z.uuid().safeParse(formData.get("id"));
  if (!id.success) return;
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.from("world_creators").delete().eq("id", id.data);
  if (error) throw new Error(`removeWorldCreator: ${error.code}`);
  refresh();
}
