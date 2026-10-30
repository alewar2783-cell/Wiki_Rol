"use client";

import { createBrowserClient } from "@supabase/ssr";
import type { Database } from "@/lib/database.types";
import { getPublicEnv } from "@/lib/env";

// Cliente de Supabase para el navegador. Solo se usa para el TIEMPO REAL (avisos de tiradas
// nuevas, F5.3): todo lo demás se pide desde el servidor. Usa la llave pública y la sesión del
// usuario, así que las reglas RLS deciden qué avisos le llegan.

let client: ReturnType<typeof createBrowserClient<Database>> | null = null;

export function getSupabaseBrowserClient() {
  if (!client) {
    const { supabaseUrl, supabasePublishableKey } = getPublicEnv();
    client = createBrowserClient<Database>(supabaseUrl, supabasePublishableKey);
  }
  return client;
}

/**
 * El cliente listo para el tiempo real: con la sesión del usuario ya puesta. Si se suscribe antes
 * de leerla, entra como anónimo y la base de datos rechaza la suscripción (no hay permiso para
 * leer roll_events), aunque el canal diga "conectado".
 */
export async function getRealtimeClient() {
  const supabase = getSupabaseBrowserClient();
  const {
    data: { session },
  } = await supabase.auth.getSession();
  if (session) await supabase.realtime.setAuth(session.access_token);
  return supabase;
}
