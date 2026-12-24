import type { RestoreSchema } from "./read-backup";

/** Una restauración que quedó a medias. */
export type PendingRestore = {
  worldId: string;
  name: string;
  /** Huella del ZIP con el que se empezó. */
  source: string;
  /** Filas ya cargadas de cada tabla. */
  loaded: Record<string, number>;
  /** 0 mientras se cargan filas y archivos; después, el paso de la comprobación final. */
  step: number;
  createdAt: string;
};

/** Lo que hay que saber de la base antes de abrir un ZIP. */
export type RestoreLimits = {
  schema: RestoreSchema;
  schemaVersion: string;
  /** Sin contar lo que ya subió la restauración a medias. */
  usedBytes: number;
  totalBytes: number;
  /** El lugar es solo de esta persona (un DM invitado). Si no, es el de todos los mundos. */
  own: boolean;
};

/** Lo que la base tuvo que arreglar (`advance_world_restore`). */
export type RestoreReport = {
  /** Filas que apuntaban a algo que no vino en el ZIP, por tabla. */
  removed: Record<string, number>;
  /** Datos sueltos que quedaron vacíos por lo mismo, por columna. */
  emptied: Record<string, number>;
  /** Cosas que quedaron solo para el GM porque no se pudo saber quién las veía. */
  hidden: number;
  missingFiles: number;
};

export type RestoreError =
  "notAllowed" | "pending" | "tooBig" | "invalid" | "worldCap" | "noRoom" | "generic";
export type RestoreResult<T> = ({ ok: true } & T) | { ok: false; error: RestoreError };
export type AdvanceResult = RestoreResult<{
  step: number;
  steps: number;
  done: { slug: string; report: RestoreReport } | null;
}>;
