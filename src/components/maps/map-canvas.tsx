"use client";

import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { useRouter } from "next/navigation";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { ImageOverlay, MapContainer, Marker, Tooltip, useMap, useMapEvents } from "react-leaflet";
import { es } from "@/i18n/es";
import { clampPoint, fromLatLng, toLatLng } from "@/lib/maps/pins";
import type { MapData, MapPin } from "@/lib/maps/types";
import {
  imageBounds,
  isDragClick,
  isInternalHref,
  isModifiedClick,
  layersOn,
  MAP_ZOOM_SNAP,
  mapImageUrl,
  maxBoundsFor,
  maxZoomFor,
  pinMarker,
  pinWrapClass,
  stackedLayers,
  visiblePins,
  type LeafletBounds,
  type MapEditorHandlers,
} from "@/lib/maps/viewer";
import { FogLayer } from "./fog-layer";
import { FogPainter } from "./fog-painter";
import { type FogRender, fogPins } from "./fog-state";
import type { FogPaintHandlers } from "./fog-tools";
import { LayerPanel } from "./layer-panel";
import "./map-canvas.css";
import { pinIconSvg } from "./pin-icons";

// El mapa de Leaflet. Solo corre en el navegador (MapViewer lo carga con next/dynamic, ssr:false):
// Leaflet toca `window` al importarse. Las coordenadas con el eje Y invertido pasan siempre por
// `toLatLng` / `fromLatLng`; la lógica que no necesita Leaflet vive en src/lib/maps/viewer.ts.

type Props = {
  data: MapData;
  worldSlug: string;
  editor?: MapEditorHandlers;
  /** Niebla de guerra (F9b): sin esto el mapa se ve entero. */
  fog?: FogRender;
  /** Modo «Niebla» del GM: el puntero pinta y el mapa no se arrastra. Sin esto, el mapa se mueve como siempre. */
  paint?: FogPaintHandlers;
};

/**
 * Los límites de zoom y de desplazamiento dependen del tamaño de la pantalla: no se puede alejar
 * más que el encaje de la imagen, ni acercar más de 3 niveles, ni salirse un 20 % de los bordes.
 * Se recalculan cada vez que cambia el tamaño del contenedor.
 */
function ViewLimits({ bounds, maxBounds }: { bounds: LeafletBounds; maxBounds: LeafletBounds }) {
  const map = useMap();
  useEffect(() => {
    let fitted = false;
    const apply = () => {
      const size = map.getSize();
      if (size.x === 0 || size.y === 0) return; // oculto: se aplica cuando tenga tamaño
      // getBoundsZoom respeta los límites actuales: se sueltan para medir el encaje de verdad
      map.setMinZoom(-Infinity);
      map.setMaxZoom(Infinity);
      const fit = map.getBoundsZoom(bounds);
      map.setMinZoom(fit);
      map.setMaxZoom(maxZoomFor(fit));
      map.setMaxBounds(maxBounds);
      if (!fitted) {
        map.fitBounds(bounds, { animate: false });
        fitted = true;
      }
    };
    apply();
    const container = map.getContainer();
    const observer = new ResizeObserver(() => {
      map.invalidateSize({ animate: false });
      apply();
    });
    observer.observe(container);
    return () => observer.disconnect();
  }, [map, bounds, maxBounds]);
  return null;
}

/** Clic en un lugar vacío de la imagen → el punto en píxeles de la imagen (solo con `editor`). */
function MapClicks({ data, editor }: { data: MapData; editor: MapEditorHandlers }) {
  useMapEvents({
    click(event) {
      const point = fromLatLng([event.latlng.lat, event.latlng.lng], data.height);
      const inside =
        point.x >= 0 && point.x <= data.width && point.y >= 0 && point.y <= data.height;
      if (inside) editor.onMapClick?.(point);
    },
  });
  return null;
}

function PinMarker({
  pin,
  data,
  worldSlug,
  editor,
}: {
  pin: MapPin;
  data: MapData;
  worldSlug: string;
  editor?: MapEditorHandlers;
}) {
  const { x, y } = pin;
  const { height, width, id: mapId } = data;
  const position = useMemo(() => toLatLng({ x, y }, height), [x, y, height]);
  const { html, tooltip } = useMemo(
    () => pinMarker(pin, { worldSlug, mapId, iconSvg: pinIconSvg }),
    [pin, worldSlug, mapId],
  );
  const selected = editor?.selectedPinId === pin.id;
  // iconSize 0×0: el contenedor es un punto en la coordenada y el CSS dibuja el pin centrado en él
  const icon = useMemo(
    () => L.divIcon({ html, className: pinWrapClass(selected), iconSize: [0, 0] }),
    [html, selected],
  );
  const draggable = editor?.draggablePins === true;
  const eventHandlers = useMemo(
    () => ({
      click: () => editor?.onPinClick?.(pin.id),
      dragend: async (event: L.LeafletEvent) => {
        const marker = event.target as L.Marker;
        const { lat, lng } = marker.getLatLng();
        const point = clampPoint(fromLatLng([lat, lng], height), { width, height });
        // El pin queda dentro de la imagen aunque se soltara fuera (y con un número, si algo falló)
        if (Number.isFinite(point.x) && Number.isFinite(point.y)) {
          marker.setLatLng(toLatLng(point, height));
          const saved = await editor?.onPinMoved?.(pin.id, point);
          if (saved === false) marker.setLatLng(position); // no se guardó: vuelve a donde estaba
        } else {
          marker.setLatLng(position);
        }
      },
    }),
    [editor, pin.id, height, width, position],
  );

  return (
    <Marker
      position={position}
      icon={icon}
      draggable={draggable}
      // El foco lo lleva el enlace del pin; el contenedor no necesita su propio tabindex
      keyboard={false}
      riseOnHover
      zIndexOffset={selected ? 1000 : 0}
      eventHandlers={eventHandlers}
    >
      {tooltip && (
        <Tooltip direction="top" offset={[0, -18]}>
          {tooltip}
        </Tooltip>
      )}
    </Marker>
  );
}

function MapCanvasView({ data, worldSlug, editor, fog, paint }: Props) {
  const router = useRouter();
  const rootRef = useRef<HTMLDivElement>(null);
  const [off, setOff] = useState<Record<string, boolean>>({});
  const on = useMemo(() => layersOn(data.layers, off), [data.layers, off]);
  const size = useMemo(
    () => ({ width: data.width, height: data.height }),
    [data.width, data.height],
  );
  const bounds = useMemo(() => imageBounds(size), [size]);
  const maxBounds = useMemo(() => maxBoundsFor(size), [size]);
  const stacked = useMemo(() => stackedLayers(data.layers, on), [data.layers, on]);
  // En la vista de jugador los pines bajo una celda oculta no se dibujan (ni el enlace ni la etiqueta)
  const pins = useMemo(() => fogPins(visiblePins(data.pins, on), fog), [data.pins, on, fog]);
  const editing = editor !== undefined;
  const painting = paint !== undefined;

  // Los enlaces de los pines son HTML crudo dentro de un divIcon, no `next/link`: un clic haría una
  // navegación completa y cortaría el audio persistente. Se intercepta aquí (delegación) y se
  // navega con el router. Los pines a páginas llevan `data-mention-id`: de esos se ocupa
  // MentionPreview (tarjeta, pulsación larga del móvil y navegación) y aquí solo se cuida el arrastre.
  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    let down: { x: number; y: number } | null = null;
    const onPointerDown = (event: PointerEvent) => {
      down = { x: event.clientX, y: event.clientY };
    };
    const onClick = (event: MouseEvent) => {
      const anchor =
        event.target instanceof Element
          ? event.target.closest<HTMLAnchorElement>("a.wiki-map-pin")
          : null;
      // La pulsación sirve para un solo clic: si no, un Enter de teclado vería una vieja
      const start = down;
      down = null;
      if (!anchor) return;
      // Arrastrar el mapa empezando sobre un pin no es un clic en el pin
      if (isDragClick({ start, detail: event.detail, x: event.clientX, y: event.clientY })) {
        event.preventDefault();
        return;
      }
      // En edición el clic selecciona el pin: no se va a ningún lado (y pintando la niebla tampoco)
      if (editing || painting) {
        event.preventDefault();
        return;
      }
      if (event.defaultPrevented || isModifiedClick(event)) return; // nueva pestaña, etc.
      if (anchor.closest("[contenteditable='true']")) return; // dentro del editor no se navega
      if (anchor.hasAttribute("data-mention-id")) return; // lo navega MentionPreview
      const href = anchor.getAttribute("href");
      if (!isInternalHref(href)) return;
      event.preventDefault();
      router.push(href);
    };
    root.addEventListener("pointerdown", onPointerDown, true);
    root.addEventListener("click", onClick);
    return () => {
      root.removeEventListener("pointerdown", onPointerDown, true);
      root.removeEventListener("click", onClick);
    };
  }, [editing, painting, router]);

  return (
    // `isolate`: los z-index de los paneles de Leaflet (hasta 1000) no pueden quedar por encima de
    // la tarjeta de vista previa (z-50) ni del resto de la aplicación
    <div
      ref={rootRef}
      role="region"
      aria-label={es.maps.mapLabel(data.name)}
      className={`wiki-map relative isolate h-full w-full overflow-hidden${editing ? " wiki-map--editing" : ""}${painting ? " wiki-map--fog-painting" : ""}`}
    >
      <MapContainer
        // Otra imagen base u otro tamaño: Leaflet vuelve a empezar encajado
        key={`${data.id}:${data.baseAssetId}:${data.width}x${data.height}`}
        crs={L.CRS.Simple}
        bounds={bounds}
        zoomSnap={MAP_ZOOM_SNAP}
        maxBoundsViscosity={0.9}
        attributionControl={false}
        className="h-full w-full"
      >
        <ViewLimits bounds={bounds} maxBounds={maxBounds} />
        {editor && <MapClicks data={data} editor={editor} />}
        {paint && <FogPainter height={data.height} paint={paint} />}
        <ImageOverlay url={mapImageUrl(worldSlug, data.baseAssetId)} bounds={bounds} zIndex={1} />
        {stacked.map((layer, index) => (
          <ImageOverlay
            key={layer.id}
            url={mapImageUrl(worldSlug, layer.assetId)}
            bounds={bounds}
            opacity={layer.opacity}
            zIndex={2 + index}
          />
        ))}
        {fog?.mask && <FogLayer mask={fog.mask} alpha={fog.alpha} size={size} />}
        {pins.map((pin) => (
          <PinMarker key={pin.id} pin={pin} data={data} worldSlug={worldSlug} editor={editor} />
        ))}
      </MapContainer>
      {data.layers.length > 0 && (
        <div className="absolute top-2 right-2 z-[1000]">
          <LayerPanel
            layers={data.layers}
            on={on}
            onToggle={(layerId) =>
              setOff((current) => ({ ...current, [layerId]: !current[layerId] }))
            }
          />
        </div>
      )}
    </div>
  );
}

/**
 * Con `cacheComponents` Next deja las pantallas anteriores ocultas (React `Activity`) y las vuelve a mostrar al volver
 * atrás o seguir un enlace. Al ocultarse, react-leaflet destruye el mapa pero no se entera de que debe crearlo otra
 * vez: la pantalla reaparecía rota («Map container is being reused»). Los efectos de layout se limpian al ocultarse:
 * ahí se cambia la `key` y el mapa nace limpio, ya a la vista.
 */
export function MapCanvas(props: Props) {
  const [generation, setGeneration] = useState(0);
  useLayoutEffect(() => () => setGeneration((current) => current + 1), []);
  return <MapCanvasView key={generation} {...props} />;
}
