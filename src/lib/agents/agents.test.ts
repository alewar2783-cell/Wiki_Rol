import { describe, expect, it } from "vitest";
import { agentOrigin, isSafeAuthVersion, mcpUrl, RESOURCE_METADATA_PATH } from "./oauth";

describe("isSafeAuthVersion", () => {
  it("acepta la versión probada y las posteriores", () => {
    for (const v of ["v2.200.0", "2.200.0", "v2.200.1", "v2.201.0", "v3.0.0", "rc2.200.1-rc.1"]) {
      expect(isSafeAuthVersion(v), v).toBe(true);
    }
  });
  it("rechaza las anteriores y lo que no se entiende", () => {
    for (const v of ["v2.197.0", "v2.199.9", "v1.999.0", "", "latest", undefined, null, 2200]) {
      expect(isSafeAuthVersion(v), String(v)).toBe(false);
    }
  });
});

describe("agentOrigin", () => {
  it("reconoce a Claude y a Claude Code", () => {
    expect(agentOrigin("https://claude.ai/api/mcp/auth_callback")).toBe("claude");
    expect(agentOrigin("http://localhost:3118/callback")).toBe("local");
    expect(agentOrigin("http://127.0.0.1/callback")).toBe("local");
  });
  it("rechaza cualquier otra dirección, aunque se parezca", () => {
    for (const uri of [
      "https://claude.ai.malo.test/api/mcp/auth_callback",
      "https://claude.ai/api/mcp/auth_callback?x=1",
      "https://claude.ai/otra",
      "http://claude.ai/api/mcp/auth_callback",
      "https://localhost/callback",
      "http://localhost.malo.test/callback",
      "http://localhost@malo.test/callback",
      "http://localhost:3000/oauth/consent",
      "javascript:alert(1)",
      "",
    ]) {
      expect(agentOrigin(uri), uri).toBeNull();
    }
  });
});

it("la dirección es la misma con o sin barra final", () => {
  expect(mcpUrl("https://wiki.test")).toBe("https://wiki.test/api/mcp");
  expect(mcpUrl("https://wiki.test/")).toBe("https://wiki.test/api/mcp");
  expect(RESOURCE_METADATA_PATH).toBe("/.well-known/oauth-protected-resource/api/mcp");
});
