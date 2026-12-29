"use server";

import { createHash, randomBytes } from "node:crypto";
import { z } from "zod";
import { esAssistant } from "@/i18n/assistant";
import { CHAT_CALLBACK_PATH } from "@/lib/agents/oauth";
import type { WikiLink } from "@/lib/assistant/storage";
import { getPublicEnv } from "@/lib/env";
import { canConnectAgents } from "@/server/queries/agents";
import { getCurrentProfile } from "@/server/queries/profile";
import { createSupabaseServerClient } from "@/server/supabase";

// «Permitir» del chat «Mi IA»: consigue para el navegador una llave de IA igual a la de Claude, sin salir de la pantalla. Es el
// mismo recorrido (registrarse, pedir permiso, que la persona apruebe, cambiar el código por la llave), hecho de una vez con la
// sesión de quien toca el botón. La llave puede lo mismo que la de Claude: la base la reconoce por `client_id` y no la deja salir
// de la lista de `ai_allowed_functions()`. La clave de la IA no pasa por acá.

const t = esAssistant.connect;
const DAYS = 90;
const input = z.object({ worldSlug: z.string().min(1).max(200), propose: z.boolean() });

type Outcome = { ok: true; link: WikiLink } | { ok: false; error: string };

const registered = z.object({ client_id: z.string().min(1) });
const tokens = z.object({ access_token: z.string().min(1), refresh_token: z.string().min(1) });

/** Un pedido a Supabase Auth como lo haría cualquier IA: sin la sesión de la persona. */
function askAuth(path: string, init: RequestInit) {
  const { supabaseUrl, supabasePublishableKey } = getPublicEnv();
  return fetch(`${supabaseUrl}/auth/v1/oauth${path}`, {
    ...init,
    cache: "no-store",
    redirect: "manual",
    signal: AbortSignal.timeout(10_000),
    headers: { apikey: supabasePublishableKey, ...init.headers },
  });
}

export async function connectAssistant(raw: z.input<typeof input>): Promise<Outcome> {
  const parsed = input.safeParse(raw);
  const profile = await getCurrentProfile();
  if (!parsed.success || !profile) return { ok: false, error: t.failed };
  if (!(await canConnectAgents())) return { ok: false, error: t.unavailable };

  const supabase = await createSupabaseServerClient();
  const { data: world } = await supabase
    .from("worlds")
    .select("id")
    .eq("slug", parsed.data.worldSlug)
    .maybeSingle();
  if (!world) return { ok: false, error: t.failed };

  let connectionId: string | null = null;
  try {
    const callback = new URL(CHAT_CALLBACK_PATH, getPublicEnv().siteUrl).toString();
    const register = await askAuth("/clients/register", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        client_name: t.clientName,
        redirect_uris: [callback],
        token_endpoint_auth_method: "none",
        grant_types: ["authorization_code", "refresh_token"],
        response_types: ["code"],
      }),
    });
    if (!register.ok) throw new Error(`register ${register.status}`);
    const clientId = registered.parse(await register.json()).client_id;

    const verifier = randomBytes(32).toString("base64url");
    const state = randomBytes(16).toString("base64url");
    const query = new URLSearchParams({
      response_type: "code",
      client_id: clientId,
      redirect_uri: callback,
      state,
      scope: "email",
      code_challenge_method: "S256",
      code_challenge: createHash("sha256").update(verifier).digest("base64url"),
    });
    const asked = await askAuth(`/authorize?${query}`, { method: "GET" });
    const location = asked.headers.get("location");
    const authorizationId = location && new URL(location).searchParams.get("authorization_id");
    if (!authorizationId) throw new Error(`authorize ${asked.status}`);

    const details = await supabase.auth.oauth.getAuthorizationDetails(authorizationId);
    if (details.error) throw new Error("details");

    const connected = await supabase.rpc("connect_agent", {
      p_client_id: clientId,
      p_world_id: world.id,
      p_name: t.connectionName,
      p_propose: parsed.data.propose,
      p_days: DAYS,
    });
    if (connected.error) {
      if (connected.error.message === "TOO_MANY_CONNECTIONS")
        return { ok: false, error: t.tooMany };
      throw new Error(`connect_agent ${connected.error.code}`);
    }
    connectionId = connected.data;

    const approved = await supabase.auth.oauth.approveAuthorization(authorizationId, {
      skipBrowserRedirect: true,
    });
    if (approved.error) throw new Error("approve");
    const back = new URL(approved.data.redirect_url);
    const code = back.searchParams.get("code");
    if (!code || back.searchParams.get("state") !== state || !back.href.startsWith(callback)) {
      throw new Error("code");
    }

    const exchange = await askAuth("/token", {
      method: "POST",
      body: new URLSearchParams({
        grant_type: "authorization_code",
        code,
        client_id: clientId,
        redirect_uri: callback,
        code_verifier: verifier,
      }),
    });
    if (!exchange.ok) throw new Error(`token ${exchange.status}`);
    const { access_token, refresh_token } = tokens.parse(await exchange.json());
    return {
      ok: true,
      link: {
        connectionId,
        clientId,
        accessToken: access_token,
        refreshToken: refresh_token,
        canPropose: parsed.data.propose,
      },
    };
  } catch (error) {
    // Solo en qué paso falló: nunca la llave ni el código
    console.error(
      "connectAssistant",
      error instanceof z.ZodError ? "answer" : (error as Error).message,
    );
    if (connectionId) await supabase.rpc("disconnect_agent", { p_id: connectionId });
    return { ok: false, error: t.failed };
  }
}

/** Corta las llaves del chat. Las que ya estaban cortadas no molestan. */
export async function disconnectAssistant(connectionIds: string[]): Promise<void> {
  const ids = z.array(z.uuid()).max(20).safeParse(connectionIds);
  if (!ids.success || ids.data.length === 0) return;
  const supabase = await createSupabaseServerClient();
  for (const id of ids.data) {
    const { data: clientId, error } = await supabase.rpc("disconnect_agent", { p_id: id });
    if (error) throw new Error(`disconnectAssistant: ${error.code}`);
    // Si esto falla no importa: la base ya la cortó (igual que disconnectAgent)
    if (clientId) await supabase.auth.oauth.revokeGrant({ clientId });
  }
}
