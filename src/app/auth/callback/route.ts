import { revalidatePath } from "next/cache";
import { NextResponse, type NextRequest } from "next/server";
import { safeNextPath } from "@/lib/auth/next-path";
import { createSupabaseServerClient } from "@/server/supabase";

/**
 * Google nos devuelve aquí con un "code" de un solo uso.
 * Lo cambiamos por una sesión (cookies) y llevamos al usuario a "next" (p. ej. su invitación)
 * o, si no hay, a su panel.
 */
export async function GET(request: NextRequest) {
  const code = request.nextUrl.searchParams.get("code");

  if (code) {
    const supabase = await createSupabaseServerClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) {
      // Cambió quién está conectado: nada de lo que vio el anterior debe quedar en la caché
      revalidatePath("/", "layout");
      const next = safeNextPath(request.nextUrl.searchParams.get("next"));
      return NextResponse.redirect(new URL(next, request.url));
    }
  }

  return NextResponse.redirect(new URL("/auth/error", request.url));
}
