import { NextResponse, type NextRequest } from "next/server";
import { agentStatus, answerMcp, type AgentStatus } from "@/lib/agents/mcp";
import { RESOURCE_METADATA_PATH } from "@/lib/agents/oauth";
import { getPublicEnv } from "@/lib/env";

// La puerta de las IA conectadas (MCP). No usa cookies: solo la llave que trae cada pedido. No decide permisos: los decide
// la base (`check_ai_request`), que se consulta en CADA pedido; por eso «Desconectar» corta en el siguiente.

const MAX_BYTES = 64 * 1024;
const noStore = { "Cache-Control": "no-store" };

/** 401: Claude renueva su llave o vuelve a pedir permiso. Es la misma respuesta para cortada, vencida o inválida. */
function unauthorized(hadToken: boolean) {
  const metadata = new URL(RESOURCE_METADATA_PATH, getPublicEnv().siteUrl);
  const error = hadToken ? `, error="invalid_token"` : "";
  return NextResponse.json(
    { error: "unauthorized" },
    {
      status: 401,
      headers: { ...noStore, "WWW-Authenticate": `Bearer resource_metadata="${metadata}"${error}` },
    },
  );
}

/** Pregunta a la base si la conexión de esta llave sigue vigente. null: no. */
async function checkConnection(token: string): Promise<AgentStatus | null> {
  const { supabaseUrl, supabasePublishableKey } = getPublicEnv();
  const response = await fetch(`${supabaseUrl}/rest/v1/rpc/ai_connection_status`, {
    method: "POST",
    cache: "no-store",
    headers: {
      apikey: supabasePublishableKey,
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: "{}",
  });
  if (response.status === 401 || response.status === 403) return null;
  if (!response.ok) throw new Error(`ai_connection_status: ${response.status}`);
  return agentStatus.parse(await response.json());
}

export async function POST(request: NextRequest) {
  const token = /^Bearer ([\w.-]+)$/i.exec(request.headers.get("authorization") ?? "")?.[1];
  if (!token) return unauthorized(false);
  if (Number(request.headers.get("content-length") ?? 0) > MAX_BYTES) {
    return new NextResponse(null, { status: 413 });
  }

  let status: AgentStatus | null;
  try {
    status = await checkConnection(token);
  } catch (error) {
    console.error("mcp", error instanceof Error ? error.message : "error");
    return NextResponse.json({ error: "unavailable" }, { status: 503, headers: noStore });
  }
  if (!status) return unauthorized(true);

  const text = await request.text();
  if (text.length > MAX_BYTES) return new NextResponse(null, { status: 413 });
  let input: unknown = null;
  try {
    input = JSON.parse(text);
  } catch {
    // Queda null: answerMcp responde «pedido inválido»
  }
  const answer = answerMcp(input, status);
  return answer
    ? NextResponse.json(answer, { headers: noStore })
    : new NextResponse(null, { status: 202, headers: noStore });
}
