"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { es } from "@/i18n/es";
import { getPublicEnv } from "@/lib/env";
import { createSupabaseServerClient } from "@/server/supabase";

/** Resultado que la pantalla de login muestra debajo del formulario. */
export type AuthFormState = { error: string | null; email?: string };

/**
 * Cambió quién está conectado: se vacía la memoria del navegador (la caché del cliente de Next).
 * Si no, en la misma pestaña, Ana podría ver páginas que le llegaron al GM antes de salir.
 */
function forgetPreviousUser() {
  revalidatePath("/", "layout");
}

const MIN_PASSWORD_LENGTH = 6; // igual que minimum_password_length en supabase/config.toml

function text(formData: FormData, field: string): string {
  const value = formData.get(field);
  return typeof value === "string" ? value.trim() : "";
}

/**
 * A dónde ir después de entrar. Solo se aceptan rutas internas ("/unirse/ABC"),
 * nunca otra web ("//sitio-malo.com" o "https://…"): evita redirecciones abiertas.
 */
function safeNext(formData: FormData): string {
  const next = text(formData, "next");
  return next.startsWith("/") && !next.startsWith("//") ? next : "/panel";
}

/** Traduce los códigos de error de Supabase Auth a mensajes claros en español. */
function authErrorMessage(code: string | undefined): string {
  switch (code) {
    case "invalid_credentials":
      return es.auth.errors.invalidCredentials;
    case "user_already_exists":
    case "email_exists":
      return es.auth.errors.emailTaken;
    case "weak_password":
      return es.auth.errors.weakPassword;
    case "over_request_rate_limit":
    case "over_email_send_rate_limit":
      return es.auth.errors.rateLimited;
    default:
      return es.auth.errors.generic;
  }
}

/** Entrar con email y contraseña (desarrollo local; en producción se usará Google). */
export async function signInWithPassword(
  _previous: AuthFormState,
  formData: FormData,
): Promise<AuthFormState> {
  const email = text(formData, "email");
  const password = formData.get("password");
  if (!email || typeof password !== "string" || !password) {
    return { error: es.auth.errors.missingFields, email };
  }

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) {
    // Devolvemos el email para que el formulario no lo borre (la contraseña sí se borra)
    return { error: authErrorMessage(error.code), email };
  }
  forgetPreviousUser();
  redirect(safeNext(formData));
}

/** Crear una cuenta nueva con nombre, email y contraseña. */
export async function signUpWithPassword(
  _previous: AuthFormState,
  formData: FormData,
): Promise<AuthFormState> {
  const name = text(formData, "name");
  const email = text(formData, "email");
  const password = formData.get("password");
  if (!name || !email || typeof password !== "string" || !password) {
    return { error: es.auth.errors.missingFields, email };
  }
  if (password.length < MIN_PASSWORD_LENGTH) {
    return { error: es.auth.errors.weakPassword, email };
  }

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    // full_name lo usa el trigger handle_new_user para crear el perfil
    options: { data: { full_name: name } },
  });
  if (error) {
    return { error: authErrorMessage(error.code), email };
  }
  if (!data.session) {
    // Pasa si Supabase exige confirmar el email (no ocurre en local)
    return { error: es.auth.errors.confirmEmail, email };
  }
  forgetPreviousUser();
  redirect(safeNext(formData));
}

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

/** Cierra la sesión. El botón luego recarga la página entera (ver SignOutButton). */
export async function signOut(): Promise<void> {
  const supabase = await createSupabaseServerClient();
  await supabase.auth.signOut();
  forgetPreviousUser();
}
