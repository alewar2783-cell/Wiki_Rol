import { NextResponse } from "next/server";
import { mcpUrl } from "@/lib/agents/oauth";
import { getPublicEnv } from "@/lib/env";

/** Le dice a la IA dónde se pide permiso: en Supabase Auth, que después trae a la persona a /oauth/consent. */
export function GET() {
  const { siteUrl, supabaseUrl } = getPublicEnv();
  return NextResponse.json({
    resource: mcpUrl(siteUrl),
    authorization_servers: [new URL("/auth/v1", supabaseUrl).toString()],
    scopes_supported: ["email"],
    bearer_methods_supported: ["header"],
  });
}
