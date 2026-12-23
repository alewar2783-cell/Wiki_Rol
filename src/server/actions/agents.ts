"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { esAgents } from "@/i18n/agents";
import { AGENT_DAYS } from "@/lib/agents/oauth";
import type { FormState } from "@/server/actions/worlds";
import { isAgentRedirect, readAgentRequest } from "@/server/agent-authorization";
import { canConnectAgents } from "@/server/queries/agents";
import { createSupabaseServerClient } from "@/server/supabase";

const t = esAgents.errors;
const authorizationId = z.string().regex(/^[\w-]{1,200}$/);
const approval = z.object({
  authorizationId,
  worldId: z.uuid(),
  name: z.string().trim().min(1).max(60),
  permission: z.enum(["read", "propose"]),
  days: z.coerce.number().refine((days) => (AGENT_DAYS as readonly number[]).includes(days)),
});

/** La persona permite la IA. Primero la conexión en la base (sin ella la llave no sirve) y después el permiso en Supabase Auth. */
export async function approveAgent(_previous: FormState, formData: FormData): Promise<FormState> {
  const input = approval.safeParse(Object.fromEntries(formData));
  if (!input.success) return { error: t.invalid };
  const { worldId, name, permission, days } = input.data;
  if (!(await canConnectAgents())) return { error: esAgents.unavailable };

  const supabase = await createSupabaseServerClient();
  const request = await readAgentRequest(supabase, input.data.authorizationId);
  if (request.kind !== "ask") return { error: t.generic };

  const { data: connectionId, error } = await supabase.rpc("connect_agent", {
    p_client_id: request.clientId,
    p_world_id: worldId,
    p_name: name,
    p_propose: permission === "propose",
    p_days: days,
  });
  if (error) {
    console.error("connect_agent", error.code);
    return { error: error.message === "TOO_MANY_CONNECTIONS" ? t.tooMany : t.generic };
  }

  const approved = await supabase.auth.oauth.approveAuthorization(input.data.authorizationId, {
    skipBrowserRedirect: true,
  });
  if (approved.error || !isAgentRedirect(approved.data.redirect_url)) {
    await supabase.rpc("disconnect_agent", { p_id: connectionId });
    return { error: t.generic };
  }
  redirect(approved.data.redirect_url);
}

/** La persona no la permite: se le avisa a la IA y no queda nada conectado. */
export async function denyAgent(formData: FormData): Promise<void> {
  const id = authorizationId.safeParse(formData.get("authorizationId"));
  let target = "/panel";
  if (id.success) {
    const supabase = await createSupabaseServerClient();
    const { data } = await supabase.auth.oauth.denyAuthorization(id.data, {
      skipBrowserRedirect: true,
    });
    if (data && isAgentRedirect(data.redirect_url)) target = data.redirect_url;
  }
  redirect(target);
}

/** Corta una IA: la base la rechaza desde el pedido siguiente, y Supabase Auth deja de renovarle la llave. */
export async function disconnectAgent(formData: FormData): Promise<void> {
  const id = z.uuid().safeParse(formData.get("id"));
  if (!id.success) return;
  const supabase = await createSupabaseServerClient();
  const { data: clientId, error } = await supabase.rpc("disconnect_agent", { p_id: id.data });
  if (error) throw new Error(`disconnectAgent: ${error.code}`);
  // Si esto falla no importa para la seguridad: la base ya la cortó, y dropStaleGrants lo limpia después
  if (clientId) await supabase.auth.oauth.revokeGrant({ clientId });
  refresh();
}
