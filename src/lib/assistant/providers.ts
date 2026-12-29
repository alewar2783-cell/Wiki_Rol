// Las IA que se pueden usar con clave propia. El navegador habla directo con cada empresa: la clave nunca pasa por nuestro
// servidor. Va siempre en una cabecera, nunca en la dirección. Con fetch y sin las librerías de cada una: son tres formas de
// decir lo mismo y no vale la pena que la página baje tres librerías.

export type ToolDef = { name: string; description: string; inputSchema: unknown };
export type ToolCall = { id: string; name: string; args: unknown };
export type ToolResult = { call: ToolCall; text: string; isError: boolean };
/** Un turno, en el formato propio de cada IA. Se devuelve tal cual llegó: algunas firman lo que pensaron. */
export type RawTurn = Record<string, unknown>;
export type Step = { text: string; calls: ToolCall[]; raw: RawTurn };

export type AskInput = {
  key: string;
  model: string;
  system: string;
  turns: RawTurn[];
  tools: ToolDef[];
  /** La última vuelta: que conteste con lo que ya leyó. */
  final: boolean;
  signal?: AbortSignal;
};

type Provider = {
  user: (text: string) => RawTurn;
  assistant: (text: string) => RawTurn;
  results: (results: ToolResult[]) => RawTurn[];
  ask: (input: AskInput) => Promise<Step>;
  /** Las que sirven para el chat, con la recomendada primero. También comprueba la clave. */
  models: (key: string, signal?: AbortSignal) => Promise<string[]>;
};

export type ProviderProblem =
  "bad_key" | "quota" | "no_model" | "busy" | "network" | "blocked" | "too_long" | "failed";

export class ProviderError extends Error {
  constructor(readonly reason: ProviderProblem) {
    super(reason);
  }
}

type Json = Record<string, unknown>;
const record = (value: unknown): Json =>
  value && typeof value === "object" && !Array.isArray(value) ? (value as Json) : {};
const array = (value: unknown): Json[] => (Array.isArray(value) ? value.map(record) : []);
const text = (value: unknown) => (typeof value === "string" ? value : "");

function problemOf(status: number, body: string): ProviderProblem {
  if (status === 401 || status === 403 || /API_KEY_INVALID|API key not valid/i.test(body)) {
    return "bad_key";
  }
  // 402: OpenRouter y Anthropic sin saldo
  if (status === 429 || status === 402 || /credit balance|insufficient_quota/i.test(body)) {
    return "quota";
  }
  if (status === 404) return "no_model";
  return status === 500 || status === 503 || status === 529 ? "busy" : "failed";
}

const wait = (ms: number, signal?: AbortSignal) =>
  new Promise<void>((resolve, reject) => {
    const timer = setTimeout(resolve, ms);
    signal?.addEventListener("abort", () => {
      clearTimeout(timer);
      reject(signal.reason);
    });
  });

async function request(url: string, init: RequestInit, retry = true): Promise<Json> {
  let response: Response;
  try {
    response = await fetch(url, { ...init, referrerPolicy: "no-referrer", credentials: "omit" });
  } catch (error) {
    if (init.signal?.aborted) throw error;
    throw new ProviderError("network");
  }
  if (response.ok) return record(await response.json());
  const reason = problemOf(response.status, await response.text().catch(() => ""));
  // Las gratis se saturan seguido por un momento: se prueba una vez más
  if (reason === "busy" && retry) {
    await wait(2_000, init.signal ?? undefined);
    return request(url, init, false);
  }
  throw new ProviderError(reason);
}

const post = (url: string, headers: Record<string, string>, body: Json, signal?: AbortSignal) =>
  request(url, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...headers },
    body: JSON.stringify(body),
    signal,
  });

/** Lo que entienden todas de un esquema. Lo demás (topes, patrones) lo vuelve a revisar nuestro servidor. */
export function plainSchema(schema: unknown): Json {
  const source = record(schema);
  const out: Json = {};
  for (const key of ["type", "description", "enum", "required"]) {
    if (source[key] !== undefined) out[key] = source[key];
  }
  if (source.const !== undefined) out.enum = [source.const];
  if (source.properties) {
    out.properties = Object.fromEntries(
      Object.entries(record(source.properties)).map(([name, one]) => [name, plainSchema(one)]),
    );
  }
  if (source.items) out.items = plainSchema(source.items);
  // Un mapa de clave a valor (los datos de la ficha). `false` no dice nada que haga falta
  const rest = source.additionalProperties ? plainSchema(source.additionalProperties) : {};
  if (Object.keys(rest).length > 0) out.additionalProperties = rest;
  const options = source.anyOf ?? source.oneOf;
  if (Array.isArray(options)) out.anyOf = options.map(plainSchema);
  return out;
}

/** La recomendada primero, y las demás en orden. */
export function preferred(models: string[], wanted: RegExp[]): string[] {
  const sorted = [...new Set(models)].sort((a, b) => b.localeCompare(a, "en", { numeric: true }));
  const first = wanted.map((rule) => sorted.find((one) => rule.test(one))).find(Boolean);
  return first ? [first, ...sorted.filter((one) => one !== first)] : sorted;
}

// ---------------------------------------------------------------------------
// Gemini
// ---------------------------------------------------------------------------
const GOOGLE = "https://generativelanguage.googleapis.com/v1beta";

const gemini: Provider = {
  user: (value) => ({ role: "user", parts: [{ text: value }] }),
  assistant: (value) => ({ role: "model", parts: [{ text: value }] }),
  results: (results) => [
    {
      role: "user",
      parts: results.map(({ call, text: value, isError }) => ({
        functionResponse: {
          ...(call.id && { id: call.id }),
          name: call.name,
          response: isError ? { error: value } : { result: value },
        },
      })),
    },
  ],
  async ask({ key, model, system, turns, tools, final, signal }) {
    const answer = await post(
      `${GOOGLE}/models/${encodeURIComponent(model)}:generateContent`,
      { "x-goog-api-key": key },
      {
        systemInstruction: { parts: [{ text: system }] },
        contents: turns,
        tools: [
          {
            functionDeclarations: tools.map((tool) => ({
              name: tool.name,
              description: tool.description,
              parametersJsonSchema: plainSchema(tool.inputSchema),
            })),
          },
        ],
        toolConfig: { functionCallingConfig: { mode: final ? "NONE" : "AUTO" } },
      },
      signal,
    );
    const candidate = array(answer.candidates)[0];
    const content = record(candidate?.content);
    const parts = array(content.parts);
    const calls = parts.flatMap((part): ToolCall[] => {
      const call = record(part.functionCall);
      return part.functionCall
        ? [{ id: text(call.id), name: text(call.name), args: call.args ?? {} }]
        : [];
    });
    const said = parts
      .filter((part) => part.thought !== true)
      .map((part) => text(part.text))
      .join("");
    if (!said && calls.length === 0) {
      throw new ProviderError(candidate?.finishReason === "MAX_TOKENS" ? "too_long" : "blocked");
    }
    return { text: said, calls, raw: { role: "model", parts: content.parts } };
  },
  async models(key, signal) {
    const answer = await request(`${GOOGLE}/models?pageSize=200`, {
      headers: { "x-goog-api-key": key },
      signal,
    });
    const names = array(answer.models)
      .filter(
        (one) =>
          Array.isArray(one.supportedGenerationMethods) &&
          one.supportedGenerationMethods.includes("generateContent"),
      )
      .map((one) => text(one.name).replace(/^models\//, ""))
      .filter((name) => /^gemini-/.test(name))
      .filter((name) => !/image|tts|audio|live|embedding|robotics|computer/.test(name));
    return preferred(names, [/^gemini-flash-latest$/, /^gemini-[\d.]+-flash$/, /flash/]);
  },
};

// ---------------------------------------------------------------------------
// OpenAI y OpenRouter, que hablan igual
// ---------------------------------------------------------------------------
function openAiLike(base: string, pick: (models: Json[]) => string[]): Provider {
  const auth = (key: string) => ({ Authorization: `Bearer ${key}` });
  return {
    user: (content) => ({ role: "user", content }),
    assistant: (content) => ({ role: "assistant", content }),
    results: (results) =>
      results.map(({ call, text: content }) => ({ role: "tool", tool_call_id: call.id, content })),
    async ask({ key, model, system, turns, tools, final, signal }) {
      const answer = await post(
        `${base}/chat/completions`,
        auth(key),
        {
          model,
          messages: [{ role: "system", content: system }, ...turns],
          tools: tools.map((tool) => ({
            type: "function",
            function: {
              name: tool.name,
              description: tool.description,
              parameters: plainSchema(tool.inputSchema),
            },
          })),
          tool_choice: final ? "none" : "auto",
        },
        signal,
      );
      const choice = array(answer.choices)[0];
      const message = record(choice?.message);
      const calls = array(message.tool_calls).map((one): ToolCall => {
        const call = record(one.function);
        let args: unknown = null; // si llega cortado, la wiki contesta «inválido» y la IA lo corrige
        try {
          args = JSON.parse(text(call.arguments) || "{}");
        } catch {}
        return { id: text(one.id), name: text(call.name), args };
      });
      const said = text(message.content);
      if (!said && calls.length === 0) {
        throw new ProviderError(choice?.finish_reason === "length" ? "too_long" : "blocked");
      }
      return { text: said, calls, raw: message };
    },
    async models(key, signal) {
      const answer = await request(`${base}/models`, { headers: auth(key), signal });
      return pick(array(answer.data));
    },
  };
}

const openai = openAiLike("https://api.openai.com/v1", (models) =>
  preferred(
    models
      .map((one) => text(one.id))
      .filter((id) => /^gpt-/.test(id))
      .filter((id) => !/audio|realtime|image|tts|transcribe|search|instruct|codex/.test(id)),
    [/^gpt-[\d.]+-mini$/, /mini/],
  ),
);

const openrouter = openAiLike("https://openrouter.ai/api/v1", (models) =>
  preferred(
    models
      .filter(
        (one) =>
          Array.isArray(one.supported_parameters) && one.supported_parameters.includes("tools"),
      )
      .map((one) => text(one.id)),
    [/^google\/gemini.*flash.*:free$/, /:free$/],
  ),
);

// ---------------------------------------------------------------------------
// Anthropic
// ---------------------------------------------------------------------------
const ANTHROPIC = "https://api.anthropic.com/v1";
const anthropicHeaders = (key: string) => ({
  "x-api-key": key,
  "anthropic-version": "2023-06-01",
  // La clave es de la persona y está en su navegador: es el caso para el que existe esta cabecera
  "anthropic-dangerous-direct-browser-access": "true",
});

const anthropic: Provider = {
  user: (content) => ({ role: "user", content }),
  assistant: (content) => ({ role: "assistant", content }),
  results: (results) => [
    {
      role: "user",
      content: results.map(({ call, text: content, isError }) => ({
        type: "tool_result",
        tool_use_id: call.id,
        content,
        ...(isError && { is_error: true }),
      })),
    },
  ],
  async ask({ key, model, system, turns, tools, final, signal }) {
    const answer = await post(
      `${ANTHROPIC}/messages`,
      anthropicHeaders(key),
      {
        model,
        max_tokens: 16_000,
        system,
        messages: turns,
        cache_control: { type: "ephemeral" },
        tools: tools.map((tool) => ({
          name: tool.name,
          description: tool.description,
          input_schema: plainSchema(tool.inputSchema),
        })),
        tool_choice: { type: final ? "none" : "auto" },
      },
      signal,
    );
    const blocks = array(answer.content);
    if (answer.stop_reason === "refusal") throw new ProviderError("blocked");
    if (answer.stop_reason === "max_tokens") throw new ProviderError("too_long");
    const calls = blocks
      .filter((block) => block.type === "tool_use")
      .map((block): ToolCall => ({
        id: text(block.id),
        name: text(block.name),
        args: block.input,
      }));
    const said = blocks
      .filter((block) => block.type === "text")
      .map((block) => text(block.text))
      .join("");
    if (!said && calls.length === 0) throw new ProviderError("blocked");
    return { text: said, calls, raw: { role: "assistant", content: answer.content } };
  },
  async models(key, signal) {
    const answer = await request(`${ANTHROPIC}/models?limit=100`, {
      headers: anthropicHeaders(key),
      signal,
    });
    return preferred(
      array(answer.data).map((one) => text(one.id)),
      [/^claude-opus-5-6$/, /^claude-opus/],
    );
  },
};

export const PROVIDER_IDS = ["gemini", "openai", "anthropic", "openrouter"] as const;
export type ProviderId = (typeof PROVIDER_IDS)[number];
export const providers: Record<ProviderId, Provider> = { gemini, openai, anthropic, openrouter };

/** Dónde se saca la clave de cada una. */
export const KEY_PAGES: Record<ProviderId, string> = {
  gemini: "https://aistudio.google.com/apikey",
  openai: "https://platform.openai.com/api-keys",
  anthropic: "https://platform.claude.com/settings/keys",
  openrouter: "https://openrouter.ai/settings/keys",
};
