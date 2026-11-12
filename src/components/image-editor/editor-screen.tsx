"use client";

import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import { es } from "@/i18n/es";
import type { EditTarget } from "@/lib/image-edit/targets";
import type { EditorData } from "@/server/queries/image-edit";
import { defaultStrokeWidth, EditorScreenView } from "./editor-screen-view";
import { FilterPanel } from "./filter-panel";
import { Toolbar } from "./toolbar";
import { useEditorState, type EditorState } from "./use-editor-state";
import { useImageApply } from "./use-image-apply";

// F9a: la pantalla del editor de imágenes. Konva toca `window` al importarse: el escenario se carga solo en el
// navegador (`ssr: false`), igual que el mapa. Este archivo no importa Konva, así que el servidor puede renderizarlo.
const EditorStage = dynamic(() => import("./editor-stage").then((module) => module.EditorStage), {
  ssr: false,
  loading: () => <div aria-busy="true" className="bg-wiki-canvas h-full w-full animate-pulse" />,
});

const DESKTOP_QUERY = "(min-width: 768px)"; // el `md` de Tailwind
const subscribeDesktop = (notify: () => void) => {
  const query = window.matchMedia(DESKTOP_QUERY);
  query.addEventListener("change", notify);
  return () => query.removeEventListener("change", notify);
};

/** ¿Pantalla de escritorio? En el servidor se supone que sí (el escenario ni se dibuja allí). */
function useIsDesktop(): boolean {
  return useSyncExternalStore(
    subscribeDesktop,
    () => window.matchMedia(DESKTOP_QUERY).matches,
    () => true,
  );
}

/**
 * Baja la original (`fetch` → `blob` → `createImageBitmap`): así el lienzo nunca queda «contaminado» por orígenes
 * cruzados y se puede exportar. Solo corre en escritorio. Si `Activity` oculta y vuelve a mostrar la pantalla, el
 * efecto vuelve a correr pero el bitmap ya descargado se conserva.
 */
function useOriginalBitmap(data: EditorData, enabled: boolean) {
  const [bitmap, setBitmap] = useState<ImageBitmap | null>(null);
  const [failed, setFailed] = useState(false);
  const loaded = useRef<ImageBitmap | null>(null);
  const { sourceUrl, width, height } = data;

  useEffect(() => {
    if (!enabled || loaded.current) return;
    let ignore = false;
    (async () => {
      try {
        const response = await fetch(sourceUrl);
        if (!response.ok) throw new Error(String(response.status));
        const next = await createImageBitmap(await response.blob());
        if (ignore) {
          next.close();
          return;
        }
        // Debe medir lo mismo que el asset: si no, el lienzo estiraría la imagen
        if (next.width !== width || next.height !== height) {
          next.close();
          throw new Error("size");
        }
        loaded.current = next;
        setBitmap(next);
      } catch {
        if (!ignore) setFailed(true);
      }
    })();
    return () => {
      ignore = true;
    };
  }, [enabled, sourceUrl, width, height]);

  return { bitmap, failed };
}

/**
 * El escenario con la `key` que lo remonta. Al volver a una pantalla que `Activity` ocultó, react-konva destruyó el
 * escenario pero no sabe crearlo otra vez: los efectos de layout se limpian al ocultarse, ahí se cambia la `key`
 * y el escenario nace limpio, ya a la vista. Solo el escenario se remonta: el documento (dibujos, filtros, historial)
 * vive en `EditorScreen` y no se pierde.
 */
function KeyedStage({
  bitmap,
  width,
  height,
  state,
}: {
  bitmap: ImageBitmap;
  width: number;
  height: number;
  state: EditorState;
}) {
  const [generation, setGeneration] = useState(0);
  useLayoutEffect(() => () => setGeneration((current) => current + 1), []);
  return (
    <EditorStage key={generation} bitmap={bitmap} width={width} height={height} state={state} />
  );
}

type Props = {
  data: EditorData;
  target: EditTarget;
  /** A dónde se vuelve al aplicar, cancelar o volver a la original (ya validada: `safeReturnPath`). */
  backHref: string;
};

export function EditorScreen({ data, target, backHref }: Props) {
  const router = useRouter();
  const desktop = useIsDesktop();
  const state = useEditorState(data.doc);
  const { bitmap, failed } = useOriginalBitmap(data, desktop);
  const { apply, download, revert, busy, error, done } = useImageApply({
    data,
    target,
    backHref,
    bitmap,
    doc: state.doc,
  });

  // Grosor de trazo según el tamaño de la imagen (una sola vez; después manda la persona)
  const { setStrokeWidth } = state;
  const sizedStroke = useRef(false);
  useEffect(() => {
    if (sizedStroke.current) return;
    sizedStroke.current = true;
    setStrokeWidth(defaultStrokeWidth(data.width, data.height));
  }, [setStrokeWidth, data.width, data.height]);

  // Aviso del navegador al cerrar o recargar con cambios sin aplicar (`Activity` limpia el efecto al ocultarse)
  const guarded = state.dirty && !done;
  useEffect(() => {
    if (!guarded) return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [guarded]);

  const cancel = () => {
    if (guarded && !window.confirm(es.imageEditor.screen.leaveConfirm)) return;
    router.push(backHref);
  };
  const confirmRevert = () => {
    if (window.confirm(es.imageEditor.screen.revertConfirm)) void revert();
  };

  return (
    <EditorScreenView
      desktopOnly={!desktop}
      loading={bitmap === null && !failed}
      loadError={failed ? es.imageEditor.errors.loadFailed : null}
      busy={busy}
      error={error}
      edited={data.edited}
      dirty={state.dirty}
      onApply={() => void apply()}
      onDownload={() => void download()}
      onCancel={cancel}
      onRevert={confirmRevert}
      toolbar={<Toolbar state={state} />}
      stage={
        bitmap && (
          <KeyedStage bitmap={bitmap} width={data.width} height={data.height} state={state} />
        )
      }
      filters={<FilterPanel state={state} />}
    />
  );
}
