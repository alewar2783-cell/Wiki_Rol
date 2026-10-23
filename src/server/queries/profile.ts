import "server-only";
import { createSupabaseServerClient } from "@/server/supabase";

export type CurrentProfile = {
  id: string;
  displayName: string;
  avatarUrl: string | null;
  email: string | null;
};

/**
 * El perfil del usuario con sesión iniciada, o null si no hay sesión.
 * getUser() valida la sesión contra Supabase (no se fía solo de la cookie).
 * Devuelve solo los campos que la interfaz necesita.
 */
export async function getCurrentProfile(): Promise<CurrentProfile | null> {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return null;
  }

  // RLS (profiles_select_own) garantiza que solo puede leer su propio perfil
  const { data } = await supabase
    .from("profiles")
    .select("id, display_name, avatar_url")
    .eq("id", user.id)
    .maybeSingle();
  if (!data) {
    return null;
  }

  return {
    id: data.id,
    displayName: data.display_name,
    avatarUrl: data.avatar_url,
    email: user.email ?? null,
  };
}
