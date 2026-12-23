import "server-only";
import { agentOrigin, type AgentOrigin } from "@/lib/agents/oauth";
import { listMyAgentConnections } from "@/server/queries/agents";
import type { createSupabaseServerClient } from "@/server/supabase";

type Supabase = Awaited<ReturnType<typeof createSupabaseServerClient>>;

export type AgentRequest =
  | { kind: "invalid" }
  | { kind: "unknown" }
  | { kind: "done"; redirectUrl: string }
  | {
      kind: "ask";
      clientId: string;
      clientName: string;
      origin: AgentOrigin;
      host: string;
    };

/** Una dirección de vuelta ya armada por Supabase (con el código): ¿es de una IA que se acepta? */
export function isAgentRedirect(redirectUrl: string): boolean {
  try {
    const url = new URL(redirectUrl);
    return agentOrigin(url.origin + url.pathname) !== null;
  } catch {
    return false;
  }
}

/** Qué pide la IA que mandó a la persona a /oauth/consent. Lo dice Supabase Auth, no la dirección ni el formulario. */
export async function readAgentRequest(
  supabase: Supabase,
  authorizationId: string,
): Promise<AgentRequest> {
  const { data, error } = await supabase.auth.oauth.getAuthorizationDetails(authorizationId);
  if (error || !data) return { kind: "invalid" };
  // Ya la había aprobado y la conexión sigue vigente: Supabase no vuelve a preguntar
  if (!("authorization_id" in data)) {
    return isAgentRedirect(data.redirect_url)
      ? { kind: "done", redirectUrl: data.redirect_url }
      : { kind: "unknown" };
  }
  const origin = agentOrigin(data.redirect_uri);
  if (!origin) return { kind: "unknown" };
  return {
    kind: "ask",
    clientId: data.client.id,
    clientName: data.client.name,
    origin,
    host: new URL(data.redirect_uri).host,
  };
}

/**
 * Borra en Supabase Auth los permisos de IA sin conexión vigente en la wiki (vencida, o cortada al salir del mundo). Si quedaran,
 * al volver a conectar Supabase daría una llave nueva sin preguntar, y la base la rechazaría.
 */
export async function dropStaleGrants(supabase: Supabase): Promise<void> {
  const [{ data: grants }, connections] = await Promise.all([
    supabase.auth.oauth.listGrants(),
    listMyAgentConnections(),
  ]);
  const current = new Set(connections.filter((one) => !one.expired).map((one) => one.clientId));
  const stale = (grants ?? []).filter((grant) => !current.has(grant.client.id));
  await Promise.all(
    stale.map((grant) => supabase.auth.oauth.revokeGrant({ clientId: grant.client.id })),
  );
}
