import { type AtlasChanges, changesBetween, rebase } from "./edit";
import type { AtlasEdit } from "./shapes";
import type { Atlas } from "./types";

// Una sesión de edición: lo que se ve, «Deshacer», y el guardado automático. No sabe de React ni de Supabase.
//
// Cada mapa guardado tiene una revisión. Al guardar se dice cuál se vio: si otra pestaña lo cambió en el medio, la base no
// guarda nada y acá se pregunta. Nunca se pisa un cambio ajeno sin que el GM lo elija.

export type OpenAtlas = { atlas: Atlas; revisions: Record<string, string> };
export type SaveResult = { ok: true; conflicts: string[] } | { ok: false; error: string };
export type SessionIo = {
  /** Lo guardado en este momento. Null si el mapa ya no está. */
  open: () => Promise<OpenAtlas | null>;
  save: (edit: AtlasEdit) => Promise<SaveResult>;
};

export type SessionState = {
  atlas: Atlas;
  /**
   * `offline`: se reintenta solo. `conflict`: hay que elegir. `failed`: la base no lo aceptó. `gone`: el mapa ya no está.
   */
  status: "saved" | "saving" | "offline" | "conflict" | "failed" | "gone";
  error: string | null;
  /** Los mapas que cambiaron en otro lado. */
  conflicts: string[];
  canUndo: boolean;
  canRedo: boolean;
};

const UNDO_STEPS = 80;
export const SAVE_AFTER_MS = 800;
const RETRY_AFTER_MS = 4000;

export class EditSession {
  private state: SessionState;
  private saved: Atlas;
  private revisions: Record<string, string>;
  /** Revisiones propias que quedaron sin respuesta: pueden haberse guardado o no. */
  private unsure = new Set<string>();
  private past: Atlas[] = [];
  private future: Atlas[] = [];
  private timer: ReturnType<typeof setTimeout> | undefined;
  private running: Promise<void> | null = null;
  private readonly listeners = new Set<() => void>();

  constructor(
    opened: OpenAtlas,
    private readonly io: SessionIo,
  ) {
    this.saved = opened.atlas;
    this.revisions = opened.revisions;
    this.state = {
      atlas: opened.atlas,
      status: "saved",
      error: null,
      conflicts: [],
      canUndo: false,
      canRedo: false,
    };
  }

  getState = () => this.state;
  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => void this.listeners.delete(listener);
  };
  private set(change: Partial<SessionState>) {
    this.state = {
      ...this.state,
      ...change,
      canUndo: this.past.length > 0,
      canRedo: this.future.length > 0,
    };
    for (const listener of this.listeners) listener();
  }

  /** ¿Queda algo sin guardar? */
  get dirty() {
    return this.state.status !== "saved";
  }

  change(atlas: Atlas) {
    if (atlas === this.state.atlas) return;
    this.past = [...this.past, this.state.atlas].slice(-UNDO_STEPS);
    this.future = [];
    this.show(atlas);
  }
  undo() {
    const before = this.past.pop();
    if (!before) return;
    this.future.push(this.state.atlas);
    this.show(before);
  }
  redo() {
    const after = this.future.pop();
    if (!after) return;
    this.past.push(this.state.atlas);
    this.show(after);
  }
  private show(atlas: Atlas) {
    const waits = this.state.status === "conflict" || this.state.status === "gone";
    this.set({ atlas, ...(!waits && { status: "saving", error: null }) });
    if (!waits) this.later(SAVE_AFTER_MS);
  }
  private later(ms: number) {
    clearTimeout(this.timer);
    this.timer = setTimeout(() => void this.flush(), ms);
  }

  /** Guarda ya lo pendiente. Devuelve si quedó todo guardado. */
  async flush(): Promise<boolean> {
    clearTimeout(this.timer);
    while (this.running) await this.running;
    if (this.state.status === "conflict" || this.state.status === "gone") return false;
    if (!this.dirty) return true;
    this.running = this.save().finally(() => {
      this.running = null;
    });
    await this.running;
    return !this.dirty;
  }

  private async save(): Promise<void> {
    // Un guardado anterior quedó sin respuesta: primero, ver qué llegó
    if (this.unsure.size > 0 && !(await this.catchUp())) return;
    const target = this.state.atlas;
    const changes = changesBetween(this.saved, target);
    if (changes.maps.length === 0) return this.set({ status: "saved", error: null });

    const next = Object.fromEntries(changes.maps.map((map) => [map.id, crypto.randomUUID()]));
    const result = await this.io.save(this.sign(changes, next)).catch(() => null);
    if (!result) {
      for (const revision of Object.values(next)) this.unsure.add(revision);
      return this.wait();
    }
    if (!result.ok) return this.set({ status: "failed", error: result.error });
    if (result.conflicts.length > 0) {
      return this.set({ status: "conflict", conflicts: result.conflicts });
    }
    this.saved = target;
    this.revisions = { ...this.revisions, ...next };
    if (this.state.atlas === target) this.set({ status: "saved", error: null });
    else this.later(SAVE_AFTER_MS);
  }
  private sign(changes: AtlasChanges, next: Record<string, string>): AtlasEdit {
    return {
      marks: changes.marks,
      maps: changes.maps.map((map) => ({
        ...map,
        bases: [this.revisions[map.id]!], // el atlas y sus revisiones llegan juntos
        next: next[map.id]!,
      })),
    };
  }
  private wait() {
    this.set({ status: "offline" });
    this.later(RETRY_AFTER_MS);
  }
  private async read(): Promise<OpenAtlas | null> {
    const fresh = await this.io.open().catch(() => undefined);
    if (fresh === undefined) this.wait();
    else if (fresh === null) this.set({ status: "gone" });
    return fresh ?? null;
  }

  /** Vuelve a leer lo guardado. Devuelve false si no se pudo, o si otro cambió un mapa que también se cambió acá. */
  private async catchUp(): Promise<boolean> {
    const fresh = await this.read();
    if (!fresh) return false;
    const foreign = fresh.atlas.maps
      .map((map) => map.id)
      .filter((id) => {
        const revision = fresh.revisions[id]!;
        return revision !== this.revisions[id] && !this.unsure.has(revision);
      });
    const touched = changesBetween(this.saved, this.state.atlas).maps.map((map) => map.id);
    const clash = foreign.filter((id) => touched.includes(id));
    if (clash.length > 0) {
      this.set({ status: "conflict", conflicts: clash });
      return false;
    }
    this.adopt(fresh, foreign.length > 0);
    return true;
  }
  /** Lo guardado pasa a ser `fresh`, y lo mío queda encima. */
  private adopt(fresh: OpenAtlas, foreign: boolean) {
    const mine = foreign ? rebase(this.saved, this.state.atlas, fresh.atlas) : this.state.atlas;
    this.saved = fresh.atlas;
    this.revisions = fresh.revisions;
    this.unsure.clear();
    if (foreign) this.forget(); // deshacer volvería también lo que cambió otro
    this.set({ atlas: mine });
  }

  private forget() {
    this.past = [];
    this.future = [];
  }

  /** «Traer lo último»: se pierde lo que no se guardó. */
  async takeTheirs(): Promise<void> {
    const fresh = await this.io.open().catch(() => undefined);
    if (fresh === undefined) return; // sin internet: la pregunta sigue en pantalla
    if (fresh === null) return this.set({ status: "gone" });
    this.restart(fresh);
  }
  /** «Quedarme con lo mío»: pisa los mapas que cambié acá, y solo esos. La versión de antes queda guardada. */
  async keepMine(): Promise<void> {
    const fresh = await this.io.open().catch(() => undefined);
    if (fresh === undefined) return;
    if (fresh === null) return this.set({ status: "gone" });
    this.adopt(fresh, true);
    this.set({ status: "saving", conflicts: [] });
    await this.flush();
  }
  /** Al volver a la pantalla: si no hay nada a medias y algo cambió en otro lado, lo trae. */
  async refresh(): Promise<void> {
    while (this.running) await this.running;
    if (this.dirty) return; // al guardar se entera igual
    const before = this.state.atlas;
    const fresh = await this.io.open().catch(() => undefined);
    if (fresh === undefined || this.dirty || this.state.atlas !== before) return;
    if (fresh === null) return this.set({ status: "gone" });
    const same = JSON.stringify(fresh.revisions) === JSON.stringify(this.revisions);
    if (!same) this.restart(fresh);
  }
  /** Empieza de nuevo desde lo guardado (se volvió a una versión anterior). */
  restart(opened: OpenAtlas) {
    clearTimeout(this.timer);
    this.saved = opened.atlas;
    this.revisions = opened.revisions;
    this.unsure.clear();
    this.forget();
    this.set({ atlas: opened.atlas, status: "saved", error: null, conflicts: [] });
  }
}
