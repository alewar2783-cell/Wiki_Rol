import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { safeNextPath } from "@/lib/auth/next-path";
import { getPublicEnv } from "@/lib/env";
import { PANEL_REQUEST_MAX_BYTES, panelRequestPath } from "@/lib/panels/request";

/** El pedido de un panel lateral va a la dirección del panel (el porqué, en lib/panels/request.ts). null: no es uno. */
async function panelTarget(request: NextRequest): Promise<URL | null> {
  if (request.method !== "POST" || !request.headers.has("next-action")) return null;
  // Una acción sin archivos manda texto; las subidas (formularios) no se leen
  if (!request.headers.get("content-type")?.startsWith("text/plain")) return null;
  if (Number(request.headers.get("content-length") ?? 0) > PANEL_REQUEST_MAX_BYTES) return null;
  const path = panelRequestPath(request.nextUrl.pathname, await request.clone().text());
  return path ? new URL(path, request.url) : null;
}

/**
 * Proxy (antes "middleware" en Next.js 15): se ejecuta antes de cada página.
 * Su trabajo aquí es RENOVAR la sesión de Supabase cuando está por caducar y escribir las cookies
 * nuevas en la respuesta, y llevar el pedido de un panel lateral a su dirección.
 * No decide permisos: eso lo hace RLS.
 */
export async function proxy(request: NextRequest) {
  const panel = await panelTarget(request);
  const proceed = () =>
    panel ? NextResponse.rewrite(panel, { request }) : NextResponse.next({ request });
  let response = proceed();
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
        response = proceed();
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
