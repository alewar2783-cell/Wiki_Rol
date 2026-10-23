import { NextResponse, type NextRequest } from "next/server";
import { createSupabaseServerClient } from "@/server/supabase";

/**
 * Google nos devuelve aquí con un "code" de un solo uso.
 * Lo cambiamos por una sesión (cookies) y llevamos al usuario a su panel.
 */
export async function GET(request: NextRequest) {
  const code = request.nextUrl.searchParams.get("code");

  if (code) {
    const supabase = await createSupabaseServerClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) {
      return NextResponse.redirect(new URL("/panel", request.url));
    }
  }

  return NextResponse.redirect(new URL("/auth/error", request.url));
}
