"use client";

import type Konva from "konva";
import {
  memo,
  useDeferredValue,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
} from "react";
import { Arrow, Ellipse, Image as KonvaImage, Layer, Line, Rect, Stage, Text } from "react-konva";
import { es } from "@/i18n/es";
import { fitScale } from "@/lib/image-edit/export";
import { filterPlan } from "@/lib/image-edit/filters";
import { MAX_TEXT, type Shape } from "@/lib/image-edit/schema";
import { shapeNode, toImagePoint } from "@/lib/image-edit/shapes";
import { applyFilterPlan } from "./scene";
import type { EditorState, Point } from "./use-editor-state";

// F9a: escenario del editor (en pantalla). Konva toca `window` al importarse: este archivo solo se carga con
// `next/dynamic({ ssr: false })`. El Stage mide `width × height` de la IMAGEN y se escala por `fitScale`;
// los trazos y tamaños están en píxeles de imagen. Los punteros se leen del DOM (no de Konva) y se
// convierten con `toImagePoint`; así se puede arrastrar fuera del lienzo sin perder el gesto.

/** Radio del borrador en píxeles de pantalla (se pasa a píxeles de imagen al usarlo). */
const ERASER_SCREEN_PX = 10;
const clamp = (v: number, min: number, max: number) => Math.min(Math.max(v, min), max);

type Props = {
  bitmap: ImageBitmap;
  width: number;
  height: number;
  state: EditorState;
};

/** Una anotación con el descriptor compartido con la exportación (`shapeNode`). Sin eventos: solo se dibuja. */
const ShapeView = memo(function ShapeView({ shape }: { shape: Shape }) {
  const { component, props } = shapeNode(shape);
  switch (component) {
    case "Line":
      return <Line {...(props as Konva.LineConfig)} listening={false} />;
    case "Arrow":
      return <Arrow {...(props as Konva.ArrowConfig)} listening={false} />;
    case "Rect":
      return <Rect {...(props as Konva.RectConfig)} listening={false} />;
    case "Ellipse":
      return <Ellipse {...(props as Konva.EllipseConfig)} listening={false} />;
    case "Text":
      // Texto de Konva: se pinta en el canvas como texto, jamás como HTML.
      return <Text {...(props as Konva.TextConfig)} listening={false} />;
  }
});

/** Campo flotante para escribir una etiqueta: Enter o salir del campo la pone; Escape la cancela. */
function TextEntry({
  left,
  top,
  onDone,
}: {
  left: number;
  top: number;
  onDone: (text: string | null) => void;
}) {
  const ref = useRef<HTMLInputElement>(null);
  const settled = useRef(false);
  useEffect(() => ref.current?.focus(), []);
  const settle = (text: string | null) => {
    if (settled.current) return;
    settled.current = true;
    onDone(text);
  };
  return (
    <input
      ref={ref}
      type="text"
      maxLength={MAX_TEXT}
      aria-label={es.imageEditor.stage.textLabel}
      onPointerDown={(e) => e.stopPropagation()}
      onClick={(e) => e.stopPropagation()}
      onKeyDown={(e) => {
        // Mientras un IME compone (acentos, CJK), Enter confirma la composición, no el texto.
        if (e.key === "Enter" && !e.nativeEvent.isComposing) settle(e.currentTarget.value);
        if (e.key === "Escape") settle(null);
      }}
      onBlur={(e) => settle(e.currentTarget.value)}
      style={{ left, top }}
      className="bg-wiki-panel text-wiki-text border-wiki-accent rounded-wiki absolute z-10 w-48 border px-2 py-1 text-sm shadow-md"
    />
  );
}

export function EditorStage({ bitmap, width, height, state }: Props) {
  const holderRef = useRef<HTMLDivElement>(null);
  const imageRef = useRef<Konva.Image>(null);
  /** `pointerId` del puntero que dibuja ahora (un segundo dedo no abre otro gesto), o `null`. */
  const drawing = useRef<number | null>(null);
  const [box, setBox] = useState({ width: 0, height: 0 });
  const [textAt, setTextAt] = useState<{ p: Point; left: number; top: number } | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Medir el contenedor ANTES de pintar: con un contenedor de 0 px `fitScale` da 0 y Konva no acepta escala 0.
  useEffect(() => {
    const el = holderRef.current;
    if (!el) return;
    const observer = new ResizeObserver((entries) => {
      const rect = entries[0]?.contentRect;
      if (rect) setBox({ width: Math.floor(rect.width), height: Math.floor(rect.height) });
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const ready = box.width > 0 && box.height > 0;
  const scale = Math.max(0.01, fitScale(box, { width, height }));

  // Los deslizadores disparan muchos cambios seguidos: filtrar una imagen grande es caro, así que el
  // filtrado va con el valor diferido y los eventos de puntero no esperan.
  const filters = useDeferredValue(state.doc.filters);
  const plan = useMemo(() => filterPlan(filters), [filters]);
  useLayoutEffect(() => {
    const node = imageRef.current;
    if (!node) return;
    applyFilterPlan(node, plan);
    node.getLayer()?.batchDraw();
  }, [plan, bitmap, ready]);

  const toPoint = (e: ReactMouseEvent<HTMLDivElement>): Point => {
    const rect = e.currentTarget.getBoundingClientRect();
    const raw = toImagePoint({ x: e.clientX - rect.left, y: e.clientY - rect.top }, scale, {
      x: 0,
      y: 0,
    });
    return { x: clamp(raw.x, 0, width), y: clamp(raw.y, 0, height) };
  };

  const onPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 || drawing.current !== null) return;
    // El texto se abre en `onClick` (ver abajo), no aquí.
    if (state.tool === "text") return;
    const p = toPoint(e);
    setNotice(null);
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Un puntero que ya no está activo no se puede capturar; el gesto sigue sin captura.
    }
    drawing.current = e.pointerId;
    if (state.tool === "eraser") state.erase(p, ERASER_SCREEN_PX / scale);
    else state.begin(p);
  };

  // El campo de texto se abre al SOLTAR el clic: si se abriera al pulsar, el enfoque que el navegador mueve
  // después del `pointerdown` le quitaría el foco al campo recién creado y se cerraría al instante.
  const onClick = (e: ReactMouseEvent<HTMLDivElement>) => {
    if (state.tool !== "text" || e.button !== 0) return;
    const p = toPoint(e);
    setNotice(null);
    setTextAt({ p, left: p.x * scale, top: p.y * scale });
  };

  const onPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (drawing.current !== e.pointerId) return;
    const p = toPoint(e);
    if (state.tool === "eraser") state.erase(p, ERASER_SCREEN_PX / scale);
    else state.extend(p);
  };

  const endGesture = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (drawing.current !== e.pointerId) return;
    drawing.current = null;
    if (state.tool !== "eraser" && e.type === "pointerup") state.extend(toPoint(e));
    if (!state.finish()) setNotice(es.imageEditor.stage.tooMany);
  };

  const finishText = (at: NonNullable<typeof textAt>, text: string | null) => {
    // Si ya se abrió otro campo (clic en otro sitio), este no cierra el nuevo.
    setTextAt((current) => (current === at ? null : current));
    if (text !== null && !state.addText(at.p, text)) setNotice(es.imageEditor.stage.tooMany);
  };

  return (
    <div
      ref={holderRef}
      className="relative flex h-full min-h-80 w-full min-w-0 items-center justify-center overflow-hidden"
    >
      {ready && (
        <div
          role="group"
          aria-label={es.imageEditor.stage.label}
          className="relative shrink-0"
          style={{
            width: width * scale,
            height: height * scale,
            touchAction: "none",
            cursor: state.tool === "text" ? "text" : state.tool === "eraser" ? "cell" : "crosshair",
          }}
          onPointerDown={onPointerDown}
          onClick={onClick}
          onPointerMove={onPointerMove}
          onPointerUp={endGesture}
          onPointerCancel={endGesture}
          onLostPointerCapture={endGesture}
        >
          <Stage
            width={width * scale}
            height={height * scale}
            scaleX={scale}
            scaleY={scale}
            listening={false}
          >
            <Layer listening={false}>
              <KonvaImage ref={imageRef} image={bitmap} x={0} y={0} width={width} height={height} />
            </Layer>
            <Layer listening={false}>
              {state.doc.annotations.map((shape) => (
                <ShapeView key={shape.id} shape={shape} />
              ))}
            </Layer>
            {/* La forma en curso va en su propia capa: cada movimiento del puntero solo redibuja esta. */}
            <Layer listening={false}>{state.draft && <ShapeView shape={state.draft} />}</Layer>
          </Stage>
          {textAt && (
            <TextEntry
              key={`${textAt.left}:${textAt.top}`}
              left={textAt.left}
              top={textAt.top}
              onDone={(text) => finishText(textAt, text)}
            />
          )}
        </div>
      )}
      {notice && (
        <p role="status" className="text-wiki-warning absolute bottom-2 left-2 text-sm">
          {notice}
        </p>
      )}
    </div>
  );
}
