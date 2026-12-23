import "server-only";
import { isSafeAuthVersion } from "@/lib/agents/oauth";
import { getPublicEnv } from "@/lib/env";
import { readOrThrow } from "@/server/read";
import { createSupabaseServerClient } from "@/server/supabase";

/**
 * ¿Se puede conectar una IA? Hace falta que la entrada OAuth de Supabase esté encendida y que Supabase Auth sea la versión probada
 * o una posterior: con una vieja, la IA podría cambiar la contraseña de la persona (docs/PRUEBA-IA.md). Ante la duda, no.
 */
export async function canConnectAgents(): Promise<boolean> {
  const { supabaseUrl, supabasePublishableKey } = getPublicEnv();
  const ask = (path: string) =>
    fetch(`${supabaseUrl}/auth/v1${path}`, {
      headers: { apikey: supabasePublishableKey },
      cache: "no-store",
      signal: AbortSignal.timeout(5000),
    });
  try {
    const [health, server] = await Promise.all([
      ask("/health"),
      ask("/.well-known/oauth-authorization-server"),
    ]);
    if (!health.ok || !server.ok) return false;
    const { version } = (await health.json()) as { version?: unknown };
    return isSafeAuthVersion(version);
  } catch {
    return false;
  }
}

export type AgentConnection = {
  id: string;
  clientId: string;
  name: string;
  worldName: string;
  canPropose: boolean;
  expiresAt: string;
  lastUsedAt: string | null;
  expired: boolean;
};

/** Las IA que conectó la persona y no cortó. */
export async function listMyAgentConnections(): Promise<AgentConnection[]> {
  const supabase = await createSupabaseServerClient();
  const rows = await readOrThrow(supabase.rpc("my_agent_connections"), "listMyAgentConnections");
  return (rows ?? []).map((row) => ({
    id: row.id,
    clientId: row.client_id,
    name: row.name,
    worldName: row.world_name,
    canPropose: row.can_propose,
    expiresAt: row.expires_at,
    lastUsedAt: row.last_used_at,
    expired: row.expired,
  }));
}

/** ¿La IA de un GM lee los secretos? Lo dice el interruptor de la base, `ai_gm_reads_secrets()`. */
export async function agentReadsGmSecrets(): Promise<boolean> {
  const supabase = await createSupabaseServerClient();
  return (await readOrThrow(supabase.rpc("ai_gm_reads_secrets"), "agentReadsGmSecrets")) ?? true;
}

export type AgentWorld = { id: string; name: string; isGm: boolean };

/** Los mundos de la persona, para elegir a cuál entra la IA. */
export async function listAgentWorlds(userId: string): Promise<AgentWorld[]> {
  const supabase = await createSupabaseServerClient();
  const rows = await readOrThrow(
    supabase
      .from("world_members")
      .select("role, worlds(id, name)")
      .eq("user_id", userId)
      .order("joined_at", { ascending: false }),
    "listAgentWorlds",
  );
  return (rows ?? []).flatMap((row) =>
    row.worlds ? [{ id: row.worlds.id, name: row.worlds.name, isGm: row.role === "gm" }] : [],
  );
}
