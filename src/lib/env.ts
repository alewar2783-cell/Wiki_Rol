// Variables de entorno públicas (las que empiezan con NEXT_PUBLIC_ llegan también al navegador).
// Se leen "tarde" (dentro de una función) para que el build funcione aunque no existan,
// y den un error claro en cuanto alguien las use sin haberlas configurado.

function required(name: string, value: string | undefined): string {
  if (!value) {
    throw new Error(`Falta la variable de entorno ${name}. Revisa .env.local (ver .env.example).`);
  }
  return value;
}

export function getPublicEnv() {
  return {
    // Next.js solo sustituye process.env.NEXT_PUBLIC_* si se escribe así, literal
    supabaseUrl: required("NEXT_PUBLIC_SUPABASE_URL", process.env.NEXT_PUBLIC_SUPABASE_URL),
    supabasePublishableKey: required(
      "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY",
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    ),
    siteUrl: required("NEXT_PUBLIC_SITE_URL", process.env.NEXT_PUBLIC_SITE_URL),
  };
}

/**
 * Formas de entrar (FP). En tu PC: email y contraseña (y Google si lo configuraste).
 * En la web publicada: solo Google; el email se apaga con NEXT_PUBLIC_AUTH_PASSWORD_ENABLED=false
 * (y también en el panel de Supabase, que es quien de verdad lo impide).
 */
export function getAuthMethods() {
  return {
    google: process.env.NEXT_PUBLIC_AUTH_GOOGLE_ENABLED === "true",
    password: process.env.NEXT_PUBLIC_AUTH_PASSWORD_ENABLED !== "false",
  };
}
