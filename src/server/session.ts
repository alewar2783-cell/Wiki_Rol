import "server-only";
import { cache } from "react";
import { createSupabaseServerClient } from "@/server/supabase";

export type SessionUser = { id: string; email: string | null };

/**
 * Quién tiene la sesión, o null. Se averigua una sola vez por pedido. getClaims() verifica la firma de la sesión, sin
 * viajar a Supabase si el proyecto firma con claves asimétricas (si no, pregunta igual que getUser()).
 * Solo sirve para saber de quién son las filas que se piden: los permisos los pone siempre la base (RLS).
 */
export const getSessionUser = cache(async (): Promise<SessionUser | null> => {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.auth.getClaims();
  const claims = data?.claims;
  return claims?.sub ? { id: claims.sub, email: claims.email ?? null } : null;
});
