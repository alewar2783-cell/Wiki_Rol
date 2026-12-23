import { z } from "zod";
import { esAgentTools as t } from "@/i18n/agent-tools";
import { agentTools, inputSchema, readInput } from "./tools";

// Las respuestas del servidor MCP (el idioma con el que Claude habla con la wiki). Cada mensaje hace UN pedido a la base con la
// llave de la IA: el de la herramienta, o el estado de la conexión. Ahí se decide si la llave sirve, y ahí se cuentan los topes.

/** Por qué la base no contestó: la llave no sirve, se pasó de un tope, o falló. */
export class AgentRefusal extends Error {
  constructor(readonly reason: "denied" | "too_fast" | "conversation_limit" | "failed") {
    super(reason);
  }
}

/** Llama a una función de la base con la llave de la IA. Lanza `AgentRefusal`. */
export type AskDatabase = (rpc: string, args: Record<string, unknown>) => Promise<unknown>;

const VERSIONS = ["2025-11-25", "2025-06-18", "2025-03-26"];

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

/** La respuesta a un mensaje, o null si no lleva (un aviso). Lanza `AgentRefusal` si la llave no sirve. */
export async function answerMcp(input: unknown, ask: AskDatabase) {
  const check = () => ask(agentTools.estado_de_la_conexion!.rpc, {});
  const parsed = message.safeParse(input);
  if (!parsed.success) {
    await check();
    return failure(null, -32600, "Invalid Request");
  }
  const { id, method, params } = parsed.data;
  if (id === undefined) {
    await check();
    return null;
  }
  const result = (value: object) => ({ jsonrpc: "2.0" as const, id, result: value });

  if (method === "tools/call") {
    const name = String(params?.name);
    const tool = Object.hasOwn(agentTools, name) ? agentTools[name] : undefined;
    const request = tool && readInput(tool, params?.arguments);
    if (!tool || request?.kind === "invalid") {
      await check();
      const at = request?.kind === "invalid" && request.at?.filter(Boolean).slice(0, 5).join(", ");
      const invalid = `Invalid arguments${at ? `: ${at.slice(0, 300)}` : ""}`;
      return failure(id, -32602, tool ? invalid : "Unknown tool");
    }
    const answer = (text: string, isError = false) =>
      result({ content: [{ type: "text", text }], ...(isError && { isError }) });
    try {
      if (request?.kind !== "ok") {
        await check();
        return answer(t.notFound);
      }
      const data = await ask(tool.rpc, request.args);
      const text = data === null ? t.notFound : tool.render(data);
      return typeof text === "string" ? answer(text) : answer(text.error, true);
    } catch (error) {
      if (error instanceof AgentRefusal && error.reason === "denied") throw error;
      const reason = error instanceof AgentRefusal ? error.reason : "failed";
      // Sin el contenido: lo que no se pudo escribir puede ser un texto de la wiki
      if (reason === "failed") console.error("mcp", name, (error as Error).name);
      return answer(t.refused[reason as Exclude<AgentRefusal["reason"], "denied">], true);
    }
  }

  await check();
  switch (method) {
    case "initialize": {
      const asked = params?.protocolVersion;
      return result({
        protocolVersion:
          typeof asked === "string" && VERSIONS.includes(asked) ? asked : VERSIONS[0],
        capabilities: { tools: {} },
        serverInfo: { name: "wiki-rol", title: t.title, version: "1.2.0" },
        instructions: t.instructions,
      });
    }
    case "ping":
      return result({});
    case "tools/list":
      return result({
        tools: Object.entries(agentTools).map(([name, tool]) => ({
          name,
          title: tool.title,
          description: tool.description,
          inputSchema: inputSchema(tool),
          // Proponer guarda algo, pero no cambia ni borra nada de la wiki
          annotations: tool.propose
            ? {
                readOnlyHint: false,
                destructiveHint: false,
                idempotentHint: true,
                openWorldHint: false,
              }
            : { readOnlyHint: true, openWorldHint: false },
        })),
      });
    default:
      return failure(id, -32601, "Method not found");
  }
}
