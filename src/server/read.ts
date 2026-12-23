import "server-only";
import { randomBytes } from "node:crypto";
import { headers } from "next/headers";
import { es } from "@/i18n/es";

/** Lo que devuelve una lectura de Supabase (el error de PostgREST trae más campos; no los usamos). */
type ReadResult<T> = {
  data: T;
  error: { code?: string | null; message?: string | null } | null | undefined;
};

/**
 * Códigos de la base que significan "no existe o no lo podés ver": se tratan como una lectura
 * vacía, igual que antes, para que un error nunca revele que algo oculto existe (PERMISSIONS F-20).
 * 42501 = sin permiso · PGRST116 = una fila esperada y no llegó · PGRST301 = sesión vencida.
 */
const NOT_VISIBLE = new Set(["42501", "PGRST116", "PGRST301"]);

/** Un fallo de lectura. Su `message` es fijo y su `digest` es el código que ve el jugador. */
export class ReadError extends Error {
  readonly digest: string;
  constructor(code: string) {
    super(es.errors.title);
    this.name = "ReadError";
    this.digest = code;
  }
}

/** Un código corto para reportar ("E-7K3QX9"): sin 0/O/1/I para que se lea bien por chat. */
export function newErrorCode(): string {
  const alphabet = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";
  const bytes = randomBytes(6);
  return "E-" + Array.from(bytes, (byte) => alphabet[byte % alphabet.length]).join("");
}

/** La causa para el registro: sin correos, y corta (puede traer pedazos de datos). */
export function sanitizeCause(message: string | null | undefined): string {
  return (message ?? "")
    .replace(/[^\s@'"()]+@[^\s@'"()]+/g, "[correo]")
    .replace(/\s+/g, " ")
    .slice(0, 160);
}

/**
 * La ruta (sin parámetros), si se puede saber: en una carga directa Next no la pasa a la lectura
 * (solo hay `referer` al navegar dentro de la wiki). Si falta, la línea del registro de Vercel
 * ya trae la ruta de la petición, y `source` dice qué lectura falló.
 */
async function currentRoute(): Promise<string> {
  try {
    const list = await headers();
    const raw = list.get("next-url") ?? list.get("referer");
    if (!raw) return "desconocida";
    const path = raw.startsWith("/") ? raw : new URL(raw).pathname;
    return (path.split("?")[0] ?? path).slice(0, 120);
  } catch {
    return "desconocida";
  }
}

/**
 * Espera una lectura de Supabase y devuelve su dato. Si la base falló, lo deja escrito en el
 * registro del servidor (código, ruta y causa; nada de datos del usuario) y lanza un `ReadError`
 * para que la pantalla de error (`error.tsx`) se vea como falla, no como una lista vacía.
 * Una lectura vacía o "no lo podés ver" NO es un error: devuelve su dato, como siempre.
 */
export async function readOrThrow<T>(read: PromiseLike<ReadResult<T>>, source: string): Promise<T> {
  const { data, error } = await read;
  if (!error) return data;
  if (error.code && NOT_VISIBLE.has(error.code)) return data;

  const code = newErrorCode();
  console.error(
    JSON.stringify({
      level: "error",
      event: "read_failed",
      code,
      route: await currentRoute(),
      source,
      cause: { db: error.code ?? null, message: sanitizeCause(error.message) },
    }),
  );
  throw new ReadError(code);
}

/** Lo que la API entrega como máximo por lectura (`max_rows` en `supabase/config.toml`). */
export const PAGE_SIZE = 1000;

/**
 * Lee una lista entera, de a `PAGE_SIZE` filas: la API corta ahí sin avisar. `read` tiene que pedir siempre el mismo
 * orden y que ese orden no tenga empates (por ejemplo, el id); si no, una fila podría repetirse o faltar entre tandas.
 */
export async function readAllOrThrow<T>(
  read: (from: number, to: number) => PromiseLike<ReadResult<T[] | null>>,
  source: string,
): Promise<T[]> {
  const all: T[] = [];
  for (;;) {
    const part = (await readOrThrow(read(all.length, all.length + PAGE_SIZE - 1), source)) ?? [];
    all.push(...part);
    if (part.length < PAGE_SIZE) return all;
  }
}
