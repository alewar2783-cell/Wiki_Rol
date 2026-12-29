// Reglas para conectar una IA (T10a). Sin acceso a la base: se prueban solas.

/** La versión de Supabase Auth con la que se probó que la llave de una IA no puede tocar la cuenta (docs/PRUEBA-IA.md). */
const TESTED_AUTH = [2, 200, 0] as const;

/**
 * ¿La versión de Supabase Auth es la probada o una posterior? Antes de la 2.198 una IA conectada podía cambiar la contraseña
 * de la persona y entrar como ella. Si no se entiende la versión, no.
 */
export function isSafeAuthVersion(version: unknown): boolean {
  const parts = typeof version === "string" ? /^(?:v|rc)?(\d+)\.(\d+)\.(\d+)/.exec(version) : null;
  if (!parts) return false;
  for (const [i, min] of TESTED_AUTH.entries()) {
    const part = Number(parts[i + 1]);
    if (part !== min) return part > min;
  }
  return true;
}

export type AgentOrigin = "claude" | "local";

/**
 * A dónde se manda la llave después de aprobar. Cualquiera puede registrarse en Supabase con el nombre «Claude»: lo que
 * no se puede falsificar es la dirección de vuelta. «local» es Claude Code, un programa en la computadora de la persona.
 */
export function agentOrigin(redirectUri: string): AgentOrigin | null {
  if (redirectUri === "https://claude.ai/api/mcp/auth_callback") return "claude";
  let url: URL;
  try {
    url = new URL(redirectUri);
  } catch {
    return null;
  }
  const loopback = url.hostname === "localhost" || url.hostname === "127.0.0.1";
  const plain = !url.username && !url.password && !url.search && !url.hash;
  return url.protocol === "http:" && loopback && plain && url.pathname === "/callback"
    ? "local"
    : null;
}

export const MCP_PATH = "/api/mcp";
/** La vuelta del chat «Mi IA». No es una pantalla: el código lo toma el servidor (server/actions/assistant.ts). */
export const CHAT_CALLBACK_PATH = "/oauth/chat";
export const RESOURCE_METADATA_PATH = `/.well-known/oauth-protected-resource${MCP_PATH}`;

/** La dirección que la persona pega en Claude. Tiene que ser idéntica en todos lados: Claude la compara. */
export function mcpUrl(siteUrl: string): string {
  return new URL(MCP_PATH, siteUrl).toString();
}

export const AGENT_DAYS = [7, 30, 60, 90] as const;
export const DEFAULT_AGENT_DAYS = 30;
