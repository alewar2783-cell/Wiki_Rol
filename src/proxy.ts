import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { safeNextPath } from "@/lib/auth/next-path";
import { getPublicEnv } from "@/lib/env";

/**
 * Proxy (antes "middleware" en Next.js 15): se ejecuta antes de cada página.
 * Su único trabajo aquí es RENOVAR la sesión de Supabase cuando está por caducar
 * y escribir las cookies nuevas en la respuesta. No decide permisos: eso lo hace RLS.
 */
export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request });
  const { supabaseUrl, supabasePublishableKey } = getPublicEnv();

  const supabase = createServerClient(supabaseUrl, supabasePublishableKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet, headers) {
        for (const { name, value } of cookiesToSet) {
          request.cookies.set(name, value);
        }
        response = NextResponse.next({ request });
        for (const { name, value, options } of cookiesToSet) {
          response.cookies.set(name, value, options);
        }
        // Evita que una respuesta con la sesión de alguien quede guardada en una caché
        for (const [key, value] of Object.entries(headers)) {
          response.headers.set(key, value);
        }
      },
    },
  });

  // Debe ir antes de devolver la respuesta: dispara la renovación si hace falta
  const { data } = await supabase.auth.getClaims();

  // Si ya entraste, la portada (el botón de entrar) no tiene sentido: vas a tu panel,
  // o a donde ibas (?next=). Así, al volver a abrir la web, sigues dentro.
  if (data?.claims && request.nextUrl.pathname === "/") {
    const target = safeNextPath(request.nextUrl.searchParams.get("next"));
    const redirect = NextResponse.redirect(new URL(target, request.url));
    for (const cookie of response.cookies.getAll()) redirect.cookies.set(cookie);
    redirect.headers.set("Cache-Control", "private, no-store");
    return redirect;
  }

  return response;
}

export const config = {
  // Todas las rutas salvo archivos estáticos e imágenes
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)",
  ],
};
