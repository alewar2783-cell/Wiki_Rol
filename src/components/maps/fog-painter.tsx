"use client";

import { useEffect, useRef } from "react";
import { useMap } from "react-leaflet";
import { fromLatLng } from "@/lib/maps/pins";
import type { FogPaintHandlers, FogPoint } from "./fog-tools";

// F9b (niebla de guerra): el puntero pinta la niebla. Va DENTRO de `MapContainer` (usa `useMap()`), así
// que, igual que `FogLayer`, nace y muere con el mapa (incluida la recreación por `Activity` de
// `MapCanvas`). Mientras está montado el mapa no se arrastra con un dedo o el ratón (la rueda y el
// pellizco siguen acercando), ni se acerca con doble clic; al desmontarse todo vuelve a como estaba.

type Props = { height: number; paint: FogPaintHandlers };

export function FogPainter({ height, paint }: Props) {
  const map = useMap();
  // Siempre los manejadores más recientes, sin volver a enganchar los eventos en cada render
  const handlers = useRef(paint);
  useEffect(() => {
    handlers.current = paint;
  });

  useEffect(() => {
    const container = map.getContainer();
    const dragging = map.dragging.enabled();
    const doubleClick = map.doubleClickZoom.enabled();
    if (dragging) map.dragging.disable();
    if (doubleClick) map.doubleClickZoom.disable();

    // El puntero que está pintando (null = ninguno) y el último punto, para cerrar el trazo si el modo se apaga
    let pointerId: number | null = null;
    let last: FogPoint | null = null;

    const toPoint = (event: PointerEvent): FogPoint => {
      const latlng = map.mouseEventToLatLng(event);
      return fromLatLng([latlng.lat, latlng.lng], height);
    };

    const onDown = (event: PointerEvent) => {
      if (pointerId !== null || !event.isPrimary || event.button !== 0) return;
      // Los controles del mapa (acercar, alejar) siguen siendo botones
      if (event.target instanceof Element && event.target.closest(".leaflet-control")) return;
      pointerId = event.pointerId;
      try {
        container.setPointerCapture(event.pointerId);
      } catch {
        // sin captura el trazo sigue mientras el puntero esté sobre el mapa
      }
      event.preventDefault();
      last = toPoint(event);
      handlers.current.onStart(last);
    };

    const onMove = (event: PointerEvent) => {
      if (event.pointerId !== pointerId) return;
      last = toPoint(event);
      handlers.current.onMove(last);
    };

    const finish = (event: PointerEvent) => {
      if (event.pointerId !== pointerId) return;
      const point = event.type === "pointerup" ? toPoint(event) : (last ?? undefined);
      pointerId = null;
      last = null;
      try {
        container.releasePointerCapture(event.pointerId);
      } catch {
        // ya estaba suelto
      }
      handlers.current.onEnd(point);
    };

    container.addEventListener("pointerdown", onDown);
    container.addEventListener("pointermove", onMove);
    container.addEventListener("pointerup", finish);
    container.addEventListener("pointercancel", finish);
    // Si el navegador quita la captura sin avisar con un `pointerup` (ventana que pierde el foco, etc.)
    container.addEventListener("lostpointercapture", finish);
    return () => {
      container.removeEventListener("pointerdown", onDown);
      container.removeEventListener("pointermove", onMove);
      container.removeEventListener("pointerup", finish);
      container.removeEventListener("pointercancel", finish);
      container.removeEventListener("lostpointercapture", finish);
      // El modo se apagó con el puntero abajo: el trazo que había se da por terminado, no se pierde
      if (pointerId !== null) handlers.current.onEnd(last ?? undefined);
      // Si el mapa ya se destruyó (desmontaje de toda la pantalla) no hay nada que devolver
      try {
        if (dragging) map.dragging.enable();
        if (doubleClick) map.doubleClickZoom.enable();
      } catch {
        // mapa ya quitado
      }
    };
  }, [map, height]);

  return null;
}
