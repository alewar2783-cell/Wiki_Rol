import { z } from "zod";
import { esAgentTools } from "@/i18n/agent-tools";

// Las respuestas del servidor MCP (el idioma con el que Claude habla con la wiki). En la T10a hay una sola herramienta,
// para comprobar la conexión; las de lectura llegan con la T10b.

/** Lo que devuelve `ai_connection_status()`. */
export const agentStatus = z.object({
  connection: z.string(),
  world: z.string(),
  can_propose: z.boolean(),
  expires_at: z.string(),
});
export type AgentStatus = z.infer<typeof agentStatus>;

const VERSIONS = ["2025-11-25", "2025-06-18", "2025-03-26"];
const STATUS_TOOL = "estado_de_la_conexion";

const message = z.object({
  jsonrpc: z.literal("2.0"),
  id: z.union([z.string(), z.number()]).optional(),
  method: z.string(),
  params: z.record(z.string(), z.unknown()).optional(),
});

type Id = string | number | null;
const failure = (id: Id, code: number, text: string) => ({
  jsonrpc: "2.0" as const,
  id,
  error: { code, message: text },
});

/** La respuesta a un mensaje, o null si no lleva (un aviso). */
export function answerMcp(input: unknown, status: AgentStatus) {
  const parsed = message.safeParse(input);
  if (!parsed.success) return failure(null, -32600, "Invalid Request");
  const { id, method, params } = parsed.data;
  if (id === undefined) return null;
  const result = (value: object) => ({ jsonrpc: "2.0" as const, id, result: value });

  switch (method) {
    case "initialize": {
      const asked = params?.protocolVersion;
      return result({
        protocolVersion:
          typeof asked === "string" && VERSIONS.includes(asked) ? asked : VERSIONS[0],
        capabilities: { tools: {} },
        serverInfo: { name: "wiki-rol", title: esAgentTools.title, version: "1.0.0" },
        instructions: esAgentTools.instructions,
      });
    }
    case "ping":
      return result({});
    case "tools/list":
      return result({
        tools: [
          {
            name: STATUS_TOOL,
            title: esAgentTools.status.title,
            description: esAgentTools.status.description,
            inputSchema: { type: "object", properties: {}, additionalProperties: false },
            annotations: { readOnlyHint: true, openWorldHint: false },
          },
        ],
      });
    case "tools/call":
      if (params?.name !== STATUS_TOOL) return failure(id, -32602, "Unknown tool");
      return result({
        content: [
          {
            type: "text",
            text: esAgentTools.status.answer(
              status.world,
              status.can_propose,
              status.expires_at.slice(0, 10),
            ),
          },
        ],
      });
    default:
      return failure(id, -32601, "Method not found");
  }
}
