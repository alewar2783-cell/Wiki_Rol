import { z } from "zod";
import { ASSISTANT_PREFIX } from "./clear";
import { PROVIDER_IDS } from "./providers";

// Lo de «Mi IA» vive solo en este navegador: la clave (de la persona), la llave de lectura y la charla (de la persona en un
// mundo). Se borra con «Borrar todo» y al cerrar sesión.

const MAX_MESSAGES = 60;

const setup = z.object({
  provider: z.enum(PROVIDER_IDS),
  key: z.string().min(1),
  model: z.string().min(1),
  /** Las que ofrece esa clave, para elegir otra. */
  models: z.array(z.string()).catch([]),
});
export type Setup = z.infer<typeof setup>;

const link = z.object({
  connectionId: z.string(),
  clientId: z.string(),
  accessToken: z.string(),
  refreshToken: z.string(),
  canPropose: z.boolean(),
});
/** La llave con la que el chat lee la wiki. No es la sesión de la persona: puede menos (docs/PLAN-IA.md). */
export type WikiLink = z.infer<typeof link>;

const message = z.object({
  role: z.enum(["user", "assistant"]),
  text: z.string(),
  /** Dejó una propuesta para revisar. */
  proposed: z.boolean().optional(),
});
export type ChatMessage = z.infer<typeof message>;

function read<T>(key: string, schema: z.ZodType<T>): T | null {
  try {
    const parsed = schema.safeParse(
      JSON.parse(localStorage.getItem(ASSISTANT_PREFIX + key) ?? "null"),
    );
    return parsed.success ? parsed.data : null;
  } catch {
    return null; // sin permiso para guardar, o algo roto: como si no hubiera nada
  }
}
function write(key: string, value: unknown) {
  try {
    if (value === null) localStorage.removeItem(ASSISTANT_PREFIX + key);
    else localStorage.setItem(ASSISTANT_PREFIX + key, JSON.stringify(value));
  } catch {
    // Sin lugar o en modo privado: sigue andando hasta cerrar la pestaña
  }
}

export const readSetup = (user: string) => read(`clave:${user}`, setup);
export const writeSetup = (user: string, value: Setup | null) => write(`clave:${user}`, value);
export const readLink = (user: string, world: string) => read(`llave:${user}:${world}`, link);
export const writeLink = (user: string, world: string, value: WikiLink | null) =>
  write(`llave:${user}:${world}`, value);
export const readChat = (user: string, world: string) =>
  read(`charla:${user}:${world}`, z.array(message)) ?? [];
export const writeChat = (user: string, world: string, value: ChatMessage[]) =>
  write(`charla:${user}:${world}`, value.length === 0 ? null : value.slice(-MAX_MESSAGES));
