"use server";

import { redirect } from "next/navigation";
import { getPublicEnv } from "@/lib/env";
import { createSupabaseServerClient } from "@/server/supabase";

/** Empieza el login con Google: pide a Supabase la dirección de Google y nos manda allí. */
export async function signInWithGoogle() {
  const supabase = await createSupabaseServerClient();
  const { siteUrl } = getPublicEnv();

  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: { redirectTo: `${siteUrl}/auth/callback` },
  });

  if (error || !data.url) {
    redirect("/auth/error");
  }
  redirect(data.url);
}

/** Cierra la sesión y vuelve a la portada. */
export async function signOut() {
  const supabase = await createSupabaseServerClient();
  await supabase.auth.signOut();
  redirect("/");
}
