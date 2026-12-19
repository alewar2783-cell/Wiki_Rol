"use client";

import dynamic from "next/dynamic";
import { useRouter } from "@/components/panels/panel-context";
import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import { es } from "@/i18n/es";
import type { EditTarget } from "@/lib/image-edit/targets";
import type { EditorData } from "@/server/queries/image-edit";
import { defaultStrokeWidth, EditorScreenView, screenKey } from "./editor-screen-view";
import { FilterPanel } from "./filter-panel";
import { Toolbar } from "./toolbar";
import { useEditorState } from "./use-editor-state";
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
 * cruzados y se puede exportar. Solo corre en escritorio. Vive en la parte con estado de la pantalla, que se
 * remonta en cada visita: la descarga empieza de nuevo y el bitmap anterior se cierra al desmontarse.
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

  // Solo al desmontar (o cuando `Activity` oculta la pantalla): libera la memoria del bitmap
  useEffect(
    () => () => {
      loaded.current?.close();
      loaded.current = null;
    },
    [],
  );

  return { bitmap, failed };
}

type Props = {
  data: EditorData;
  target: EditTarget;
  /** A dónde se vuelve al aplicar, cancelar o volver a la original (ya validada: `safeReturnPath`). */
  backHref: string;
};

/**
 * La parte con estado: el documento (dibujos, filtros, historial), la descarga de la original y el estado de
 * «Aplicar». Nunca se reutiliza entre visitas: `EditorScreen` la remonta con una `key` nueva.
 */
function EditorScreenInner({ data, target, backHref }: Props) {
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
          <EditorStage bitmap={bitmap} width={data.width} height={data.height} state={state} />
        )
      }
      filters={<FilterPanel state={state} />}
    />
  );
}

/**
 * Next guarda las pantallas que se dejan ocultas con `Activity` y las vuelve a mostrar con su estado. Aquí eso sería
 * un error: tras aplicar (o cancelar) y volver a abrir el MISMO enlace, la pantalla quedaría con «Aplicando…», los
 * dibujos viejos y la imagen de antes. Los efectos de layout se limpian al ocultarse: ahí se sube `visit` y toda la
 * parte con estado nace de cero al volver (también el escenario de Konva, que al ocultarse se destruye y no sabe
 * crearse solo). Salir del editor siempre descarta lo no aplicado. El aviso del navegador (cerrar o recargar) y
 * «Cancelar» lo advierten, pero la navegación dentro de la app (barra lateral, «Atrás») NO: descarta el dibujo sin
 * avisar. Es una limitación aceptada; no se intercepta la navegación.
 */
export function EditorScreen(props: Props) {
  const [visit, setVisit] = useState(0);
  useLayoutEffect(() => () => setVisit((current) => current + 1), []);
  return <EditorScreenInner key={screenKey(props.data, visit)} {...props} />;
}
