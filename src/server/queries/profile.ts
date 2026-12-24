import "server-only";
import { getSessionUser } from "@/server/session";
import { createSupabaseServerClient } from "@/server/supabase";

export type CurrentProfile = {
  id: string;
  displayName: string;
  avatarUrl: string | null;
  email: string | null;
};

const SIGNED_URL_SECONDS = 60 * 60; // las URLs firmadas caducan en 1 h (PERMISSIONS §6)

/**
 * El perfil del usuario con sesión iniciada, o null si no hay sesión.
 * getSessionUser() verifica la sesión (no se fía solo de la cookie).
 * Devuelve solo los campos que la interfaz necesita.
 */
export async function getCurrentProfile(): Promise<CurrentProfile | null> {
  const supabase = await createSupabaseServerClient();
  const user = await getSessionUser();
  if (!user) {
    return null;
  }

  // RLS (profiles_select_own) garantiza que solo puede leer su propio perfil
  const { data } = await supabase
    .from("profiles")
    .select("id, display_name, avatar_url, avatar_path")
    .eq("id", user.id)
    .maybeSingle();
  if (!data) {
    // Hay sesión pero no hay fila de perfil (un usuario creado por script, por ejemplo). Devolver null mandaría a
    // /panel → "/" → /panel sin fin (el proxy lleva de la portada al panel a quien tiene sesión): se arma uno mínimo.
    const email = user.email ?? null;
    return {
      id: user.id,
      displayName: email?.split("@")[0] || user.id.slice(0, 8),
      avatarUrl: null,
      email,
    };
  }

  // La foto subida tiene prioridad sobre la de Google. El bucket es privado:
  // se genera una URL firmada temporal (también pasa por las reglas de Storage).
  let avatarUrl = data.avatar_url;
  if (data.avatar_path) {
    const { data: signed } = await supabase.storage
      .from("avatars")
      .createSignedUrl(data.avatar_path, SIGNED_URL_SECONDS);
    avatarUrl = signed?.signedUrl ?? avatarUrl;
  }

  return {
    id: data.id,
    displayName: data.display_name,
    avatarUrl,
    email: user.email ?? null,
  };
}
