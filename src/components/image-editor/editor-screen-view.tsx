import type { ReactNode } from "react";
import { es } from "@/i18n/es";

// F9a: la pantalla del editor, sin estado ni Konva. Lo que cambia (barra de herramientas, lienzo, panel de
// filtros) llega como nodos; así se puede probar con renderToStaticMarkup. `editor-screen.tsx` lo conecta.

/** Qué está en marcha ahora mismo (todo se desactiva mientras tanto). */
export type Busy = "apply" | "revert" | "download" | null;

/**
 * Grosor de trazo con el que se abre el editor: crece con la imagen (en una de 4 000 px un trazo de 4 px casi no
 * se ve). ~1/300 del lado mayor, entre 2 y 12.
 */
export function defaultStrokeWidth(width: number, height: number): number {
  const side = Math.max(width, height);
  if (!Number.isFinite(side)) return 4;
  return Math.min(12, Math.max(2, Math.round(side / 300)));
}

/**
 * Clave con la que se (re)monta la parte con estado de la pantalla: una visita nueva o una imagen distinta
 * (otro destino actual, otra original, editada o no) empiezan de cero.
 */
export function screenKey(
  data: { currentAssetId: string; sourceAssetId: string; edited: boolean },
  visit: number,
): string {
  return `${data.currentAssetId}:${data.sourceAssetId}:${data.edited}:${visit}`;
}

/** Alto del lienzo: definido (el escenario de Konva mide a su contenedor), con lo que ocupan la cabecera y la barra. */
export const STAGE_HEIGHT = "calc(100dvh - 15rem)";

type Props = {
  /** Debajo de `md` no hay editor, solo el aviso. */
  desktopOnly: boolean;
  /** Se está bajando la original. */
  loading: boolean;
  loadError: string | null;
  busy: Busy;
  error: string | null;
  /** La imagen ya salió de una edición: se ofrece «Volver a la original». */
  edited: boolean;
  /** Hay cambios sin aplicar. */
  dirty: boolean;
  onApply: () => void;
  onDownload: () => void;
  onCancel: () => void;
  onRevert: () => void;
  toolbar: ReactNode;
  stage: ReactNode;
  filters: ReactNode;
};

const BUTTON =
  "rounded-wiki border-wiki-border bg-wiki-panel hover:bg-wiki-canvas border px-3 py-1 text-sm disabled:cursor-not-allowed disabled:opacity-50";
const PRIMARY =
  "rounded-wiki border-wiki-accent bg-wiki-accent text-wiki-bg border px-3 py-1 text-sm font-bold disabled:cursor-not-allowed disabled:opacity-50";

export function EditorScreenView({
  desktopOnly,
  loading,
  loadError,
  busy,
  error,
  edited,
  dirty,
  onApply,
  onDownload,
  onCancel,
  onRevert,
  toolbar,
  stage,
  filters,
}: Props) {
  const text = es.imageEditor.screen;
  if (desktopOnly) {
    return (
      <p role="note" className="border-wiki-border bg-wiki-panel rounded-wiki border p-4 text-sm">
        {text.desktopOnly}
      </p>
    );
  }

  const idle = busy === null;
  const ready = !loading && loadError === null;
  return (
    <div className="flex flex-col gap-3">
      <header className="flex flex-wrap items-center gap-2">
        <h1 className="mr-auto text-xl font-bold">{text.title}</h1>
        {edited && (
          <button type="button" className={BUTTON} disabled={!idle || !ready} onClick={onRevert}>
            {busy === "revert" ? text.reverting : text.revert}
          </button>
        )}
        <button type="button" className={BUTTON} disabled={!idle || !ready} onClick={onDownload}>
          {text.download}
        </button>
        <button type="button" className={BUTTON} disabled={!idle} onClick={onCancel}>
          {text.cancel}
        </button>
        <button
          type="button"
          className={PRIMARY}
          disabled={!idle || !ready || !dirty}
          onClick={onApply}
        >
          {busy === "apply" ? text.applying : text.apply}
        </button>
      </header>
      {error && (
        <p role="alert" className="text-wiki-danger text-sm">
          {error}
        </p>
      )}
      {loadError ? (
        <p role="alert" className="text-wiki-danger text-sm">
          {loadError}
        </p>
      ) : loading ? (
        <p role="status" className="text-wiki-muted text-sm">
          {text.loading}
        </p>
      ) : (
        <div className="flex flex-col gap-2">
          {toolbar}
          <div className="grid grid-cols-[minmax(0,1fr)_21rem] gap-3">
            <div
              className="border-wiki-border bg-wiki-canvas rounded-wiki min-w-0 border"
              style={{ height: STAGE_HEIGHT, minHeight: "20rem" }}
            >
              {stage}
            </div>
            <aside className="min-w-0 overflow-y-auto" style={{ maxHeight: STAGE_HEIGHT }}>
              {filters}
            </aside>
          </div>
        </div>
      )}
    </div>
  );
}
