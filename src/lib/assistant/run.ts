import { esAssistantPrompt as prompt } from "@/i18n/assistant-prompt";
import { ProviderError, providers, type ToolDef, type ToolResult } from "./providers";
import type { ChatMessage, Setup } from "./storage";
import type { WikiClient } from "./wiki";

/** Cuántas veces puede ir a la wiki por pregunta: cada vuelta gasta de la cuota de la persona. */
export const MAX_ROUNDS = 8;
const MAX_CALLS = 6;
const MAX_RESULT = 30_000;
const HISTORY = 16;

export type Answer = { text: string; proposed: boolean };

/** Una pregunta: la IA lee lo que necesita de la wiki y contesta. */
export async function answerQuestion({
  setup,
  wiki,
  start,
  messages,
  place,
  onTool,
  signal,
}: {
  setup: Setup;
  wiki: Pick<WikiClient, "use">;
  start: { instructions: string; tools: ToolDef[] };
  /** La charla, con la pregunta al final. */
  messages: ChatMessage[];
  /** Qué tiene abierto la persona. */
  place: { title: string; id: string | null } | null;
  onTool?: (name: string) => void;
  signal?: AbortSignal;
}): Promise<Answer> {
  const provider = providers[setup.provider];
  const system = [start.instructions, ...prompt.rules, place && prompt.place(place.title, place.id)]
    .filter(Boolean)
    .join("\n");
  // Las IA piden que empiece la persona
  const recent = messages.slice(-HISTORY);
  const turns = recent
    .slice(
      Math.max(
        0,
        recent.findIndex((one) => one.role === "user"),
      ),
    )
    .map((one) => (one.role === "user" ? provider.user(one.text) : provider.assistant(one.text)));

  let proposed = false;
  for (let round = 0; ; round++) {
    const step = await provider
      .ask({
        key: setup.key,
        model: setup.model,
        system,
        turns,
        tools: start.tools,
        final: round >= MAX_ROUNDS,
        signal,
      })
      .catch((error: unknown) => {
        // La propuesta ya está guardada: con «Probar de nuevo» quedaría dos veces
        if (proposed && error instanceof ProviderError) return null;
        throw error;
      });
    if (!step) return { text: prompt.proposedOnly, proposed };
    if (step.calls.length === 0 || round >= MAX_ROUNDS) {
      return { text: step.text.trim() || prompt.gaveUp, proposed };
    }
    turns.push(step.raw);
    const results: ToolResult[] = [];
    for (const [index, call] of step.calls.entries()) {
      // Cada pedido necesita su respuesta, aunque sea «no»
      if (index >= MAX_CALLS) {
        results.push({ call, text: prompt.tooMany, isError: true });
        continue;
      }
      onTool?.(call.name);
      const { text, isError } = await wiki.use(call.name, call.args);
      if (!isError && call.name.startsWith("proponer_")) proposed = true;
      results.push({
        call,
        isError,
        text: text.length > MAX_RESULT ? `${text.slice(0, MAX_RESULT)}\n${prompt.cut}` : text,
      });
    }
    turns.push(...provider.results(results));
  }
}
