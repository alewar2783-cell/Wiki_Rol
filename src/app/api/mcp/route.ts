import { NextResponse, type NextRequest } from "next/server";
import { AgentRefusal, answerMcp, type AskDatabase } from "@/lib/agents/mcp";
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

/** Llama a una función de la base con la llave de la IA, y con nada más: los permisos los pone la base. */
function askWith(token: string): AskDatabase {
  const { supabaseUrl, supabasePublishableKey } = getPublicEnv();
  return async (rpc, args) => {
    const response = await fetch(`${supabaseUrl}/rest/v1/rpc/${rpc}`, {
      method: "POST",
      cache: "no-store",
      headers: {
        apikey: supabasePublishableKey,
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(args),
    });
    if (response.ok) return response.json();
    const { message } = (await response.json().catch(() => ({}))) as { message?: unknown };
    if (response.status === 401 || message === "AI_NOT_ALLOWED") throw new AgentRefusal("denied");
    if (message === "AI_TOO_FAST") throw new AgentRefusal("too_fast");
    if (message === "AI_CONVERSATION_LIMIT") throw new AgentRefusal("conversation_limit");
    console.error("mcp", rpc, response.status);
    throw new AgentRefusal("failed");
  };
}

export async function POST(request: NextRequest) {
  const token = /^Bearer ([\w.-]+)$/i.exec(request.headers.get("authorization") ?? "")?.[1];
  if (!token) return unauthorized(false);
  if (Number(request.headers.get("content-length") ?? 0) > MAX_BYTES) {
    return new NextResponse(null, { status: 413 });
  }
  const text = await request.text();
  if (text.length > MAX_BYTES) return new NextResponse(null, { status: 413 });
  let input: unknown = null;
  try {
    input = JSON.parse(text);
  } catch {
    // Queda null: answerMcp responde «pedido inválido»
  }

  try {
    const answer = await answerMcp(input, askWith(token));
    return answer
      ? NextResponse.json(answer, { headers: noStore })
      : new NextResponse(null, { status: 202, headers: noStore });
  } catch (error) {
    const reason = error instanceof AgentRefusal ? error.reason : "failed";
    if (reason === "denied") return unauthorized(true);
    if (reason === "failed") {
      return NextResponse.json({ error: "unavailable" }, { status: 503, headers: noStore });
    }
    return NextResponse.json(
      { error: "too_many_requests" },
      {
        status: 429,
        headers: { ...noStore, "Retry-After": reason === "too_fast" ? "60" : "1800" },
      },
    );
  }
}
