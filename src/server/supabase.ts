import "server-only";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { connection } from "next/server";
import type { Database } from "@/lib/database.types";
import { getPublicEnv } from "@/lib/env";

/**
 * Cliente de Supabase para el servidor, con la sesión (cookies) del usuario de ESTA petición.
 * Se crea uno nuevo en cada petición: nunca se comparte entre usuarios (STRUCTURE §2, F-18).
 * Como usa la llave pública + la sesión del usuario, todas las consultas pasan por RLS.
 */
export async function createSupabaseServerClient() {
  // Supabase usa la hora actual (Date.now) para saber si la sesión caducó.
  // Con Cache Components eso solo se permite en tiempo de petición: connection() lo garantiza.
  await connection();
  const cookieStore = await cookies();
  const { supabaseUrl, supabasePublishableKey } = getPublicEnv();

  return createServerClient<Database>(supabaseUrl, supabasePublishableKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          for (const { name, value, options } of cookiesToSet) {
            cookieStore.set(name, value, options);
          }
        } catch {
          // Los Server Components no pueden escribir cookies. No pasa nada:
          // src/proxy.ts renueva la sesión en cada petición.
        }
      },
    },
  });
}
