// Lo que usa cada DM (A8a). Los topes los hace cumplir la base (migración 20261231250000): acá solo se cuentan y se muestran.

/** El espacio gratis de la base de datos, para todos los mundos. El de archivos es FREE_SPACE_BYTES. */
export const FREE_DB_BYTES = 500 * 1024 ** 2;
/** Desde qué parte del lugar se avisa. */
const WARN_AT = 0.8;

export type WorldState = "active" | "trash" | "restoring";

/** Lo que usa quien pregunta. Un tope `null` es sin tope. */
export type MyUsage = {
  canCreate: boolean;
  maxWorlds: number | null;
  maxBytes: number | null;
  bytes: number;
  worlds: { id: string; name: string; bytes: number; state: WorldState }[];
};

/** Lo que usa cada persona, para el administrador. Sin nombres de mundos: no los ve. */
export type PersonUsage = {
  /** Su lugar en la lista; `null` si ya no está. */
  id: string | null;
  email: string;
  role: "admin" | "guest" | "removed";
  me: boolean;
  maxWorlds: number | null;
  maxBytes: number | null;
  worlds: number;
  bytes: number;
  lastSeen: string | null;
  absent: boolean;
};
export type AppUsage = { filesBytes: number; dbBytes: number; people: PersonUsage[] };

/** Archivos de mundos borrados del todo (A8b). */
export type Leftovers = { files: number; bytes: number };

/** Cuánto del lugar está ocupado, de 0 a 1. Sin lugar para nada, está lleno. */
export const usedPart = (used: number, max: number): number =>
  max > 0 ? Math.min(1, used / max) : 1;

export const nearlyFull = (used: number, max: number | null): boolean =>
  max !== null && usedPart(used, max) >= WARN_AT;

/** Si ya tiene todos los mundos que puede. Cuentan los de la papelera y los que están a medio restaurar. */
export const worldCapReached = (usage: MyUsage | null): boolean =>
  usage !== null && usage.maxWorlds !== null && usage.worlds.length >= usage.maxWorlds;

/** Lo que ocupan los archivos de mundos que borró del todo y que todavía no se limpiaron. */
export const leftoverBytes = (usage: MyUsage): number =>
  Math.max(0, usage.bytes - usage.worlds.reduce((sum, world) => sum + world.bytes, 0));
