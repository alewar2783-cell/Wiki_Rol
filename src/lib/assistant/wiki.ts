import { MCP_PATH } from "@/lib/agents/oauth";
import { getPublicEnv } from "@/lib/env";
import type { ToolDef } from "./providers";
import type { WikiLink } from "./storage";

// Cómo lee la wiki el chat: por la misma puerta que Claude (/api/mcp) y con una llave de IA, nunca con la sesión de la persona.
// Así valen los mismos límites: un solo mundo, los topes, y proponer en vez de cambiar.

/** La llave no sirve más (vencida o desconectada): hay que volver a permitir. */
export class LinkLost extends Error {}
export class WikiDown extends Error {}
/** Llegó al tope de pedidos (docs/PERMISSIONS.md §5.1). */
export class WikiLimit extends Error {}

type LinkStore = { read: () => WikiLink | null; write: (link: WikiLink) => void };

/** Cambia la llave vencida por una nueva. */
async function renew(link: WikiLink, signal?: AbortSignal): Promise<WikiLink> {
  const { supabaseUrl, supabasePublishableKey } = getPublicEnv();
  const response = await fetch(`${supabaseUrl}/auth/v1/oauth/token`, {
    method: "POST",
    headers: { apikey: supabasePublishableKey },
    body: new URLSearchParams({
      grant_type: "refresh_token",
      refresh_token: link.refreshToken,
      client_id: link.clientId,
    }),
    credentials: "omit",
    signal,
  });
  if (response.status >= 500 || response.status === 429) throw new WikiDown();
  const answer = (await response.json().catch(() => ({}))) as Record<string, unknown>;
  if (!response.ok || typeof answer.access_token !== "string") throw new LinkLost();
  return {
    ...link,
    accessToken: answer.access_token,
    refreshToken:
      typeof answer.refresh_token === "string" ? answer.refresh_token : link.refreshToken,
  };
}

export function wikiClient(store: LinkStore, signal?: AbortSignal) {
  let nextId = 1;
  const send = (link: WikiLink, method: string, params: object) =>
    fetch(MCP_PATH, {
      method: "POST",
      credentials: "omit",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${link.accessToken}` },
      body: JSON.stringify({ jsonrpc: "2.0", id: nextId++, method, params }),
      signal,
    });

  async function call(method: string, params: object = {}): Promise<Record<string, unknown>> {
    const link = store.read();
    if (!link) throw new LinkLost();
    let response = await send(link, method, params);
    if (response.status === 401) {
      // Una llave de renovación se usa una sola vez: con dos pestañas, la segunda espera y toma la que consiguió la primera
      const fresh = await navigator.locks.request("wiki-ia-llave", async () => {
        const current = store.read();
        if (!current) throw new LinkLost();
        if (current.accessToken !== link.accessToken) return current;
        const renewed = await renew(current, signal);
        store.write(renewed);
        return renewed;
      });
      response = await send(fresh, method, params);
      if (response.status === 401) throw new LinkLost();
    }
    if (response.status === 429) throw new WikiLimit();
    if (!response.ok) throw new WikiDown();
    const answer = (await response.json()) as {
      result?: Record<string, unknown>;
      error?: { message?: string };
    };
    // Un pedido mal armado por la IA: se le cuenta para que lo corrija
    if (!answer.result) {
      return { isError: true, content: [{ type: "text", text: answer.error?.message ?? "Error" }] };
    }
    return answer.result;
  }

  return {
    /** Las reglas para la IA y sus herramientas, tal como las recibe Claude. */
    async start(): Promise<{ instructions: string; tools: ToolDef[] }> {
      const { instructions } = await call("initialize", {});
      const { tools } = await call("tools/list");
      return { instructions: String(instructions ?? ""), tools: (tools as ToolDef[]) ?? [] };
    },
    async use(name: string, args: unknown): Promise<{ text: string; isError: boolean }> {
      const result = await call("tools/call", { name, arguments: args });
      const content = (result.content as { text?: string }[] | undefined) ?? [];
      return {
        text: content.map((one) => one.text ?? "").join("\n"),
        isError: result.isError === true,
      };
    },
  };
}
export type WikiClient = ReturnType<typeof wikiClient>;
