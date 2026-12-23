"use client";

import { CloudFogIcon } from "@/components/icons/cloud-fog";
import { EyeIcon } from "@/components/icons/eye";
import { PencilSimpleIcon } from "@/components/icons/pencil-simple";
import { useRouter } from "next/navigation";
import { useCallback, useMemo, useState } from "react";
import { capsuleButton, GmCapsule } from "@/components/shell/gm-capsule";
import { es } from "@/i18n/es";
import { newPinInput, pinLimitReached, sanitizePoint } from "@/lib/maps/editor";
import { MAX_PINS } from "@/lib/maps/limits";
import type { MapData } from "@/lib/maps/types";
import type { FogViewer } from "@/server/queries/map-fog";
import { addPin, updatePin } from "@/server/actions/maps";
import { FogPanel, type FogPanelState } from "./fog-panel";
import { fogHiddenAlpha } from "./fog-state";
import { useFogEditor } from "./use-fog-editor";
import { useMediaQuery } from "./use-media-query";
import { useFogLive, useFogRender } from "./use-fog-live";
import { type EditorTab, MapEditorPanel, type MapGmTools } from "./map-editor-panel";
import { type MapEditorHandlers, MapViewer } from "./map-viewer";

type Props = {
  data: MapData;
  worldSlug: string;
  backTo?: { mapId: string; name: string };
  /** Solo para el GM (y no en «Ver como…»): sin esto no hay botón «Editar». */
  tools?: MapGmTools;
  /** La niebla que ve quien mira, calculada por el servidor; después se mantiene al día en tiempo real. */
  initialFog: FogViewer;
};

// La pantalla de un mapa: el visor y, para el GM en el escritorio, el modo edición (clic = pin nuevo,
// arrastrar = mover, panel lateral con el pin, las capas y los ajustes).
export function MapScreen({ data, worldSlug, backTo, tools, initialFog }: Props) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [tab, setTab] = useState<EditorTab>("pin");
  const [selectedPinId, setSelectedPinId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const { id: mapId, worldId, width, height } = data;
  const pinCount = data.pins.length;
  const { view: fogView, reload: reloadFog } = useFogLive({
    worldSlug,
    mapId,
    initial: initialFog,
  });

  // Modo «Niebla» (F9b): excluyente con «Editar». Solo el GM (`tools`), nunca en «Ver como…»
  // Solo en escritorio (`md`, 768 px): por debajo no hay panel ni botón, y el mapa vuelve a arrastrarse
  const desktop = useMediaQuery("(min-width: 768px)");
  const fogAvailable = tools !== undefined && fogView.reason !== "view-as" && desktop;
  const [fogMode, setFogMode] = useState(false);
  const [asPlayer, setAsPlayer] = useState(false);
  if (fogMode && !fogAvailable) {
    // La ventana se achicó (o pasó a «Ver como…»): el modo se apaga; el editor guarda lo pendiente al dejar de estar activo
    setFogMode(false);
    setAsPlayer(false);
  }
  const fogActive = fogMode && fogAvailable;
  const mapSize = useMemo(() => ({ width, height }), [width, height]);
  const fogEditor = useFogEditor({
    worldId,
    mapId,
    size: mapSize,
    fog: fogView.fog,
    editable: fogView.editable,
    active: fogActive,
    reload: reloadFog,
  });
  const fogPanelState: FogPanelState = fogView.editable
    ? fogView.fog
      ? "on"
      : "off"
    : fogView.reason === "view-as"
      ? "view-as"
      : "no-playthrough";
  const fogPainting = fogActive && fogPanelState === "on";
  // «Ver como jugador» solo cambia la opacidad (y los pines bajo la niebla); la máscara en vivo es la del editor
  const serverFog = useFogRender(fogView.fog, fogActive && asPlayer);
  const liveMask = fogEditor.display;
  const liveMode = fogView.fog?.mode;
  const fog = useMemo(
    () =>
      fogPainting && liveMask && liveMode
        ? { mask: liveMask, alpha: fogHiddenAlpha(liveMode, asPlayer) }
        : serverFog,
    [fogPainting, liveMask, liveMode, asPlayer, serverFog],
  );

  const pickPin = useCallback((pinId: string) => {
    setSelectedPinId(pinId);
    setTab("pin");
  }, []);

  const addAt = useCallback(
    async (point: { x: number; y: number }) => {
      setError(null);
      if (pinLimitReached(pinCount)) {
        setError(es.maps.errors.pinLimit(MAX_PINS));
        return;
      }
      const input = newPinInput(point, { width, height });
      if (!input) return;
      try {
        const result = await addPin({ worldId, mapId, ...input });
        if (!result.ok) {
          setError(result.error ?? es.maps.errors.generic);
          return;
        }
        if (result.pinId) pickPin(result.pinId);
        router.refresh();
      } catch {
        setError(es.maps.errors.generic);
      }
    },
    [pinCount, width, height, worldId, mapId, pickPin, router],
  );

  const movePin = useCallback(
    async (pinId: string, point: { x: number; y: number }) => {
      setError(null);
      const clean = sanitizePoint(point, { width, height });
      if (!clean) return false;
      try {
        const result = await updatePin(pinId, { x: clean.x, y: clean.y });
        if (!result.ok) {
          setError(result.error ?? es.maps.errors.generic);
          return false;
        }
        pickPin(pinId);
        router.refresh();
        return true;
      } catch {
        setError(es.maps.errors.generic);
        return false;
      }
    },
    [width, height, pickPin, router],
  );

  // Memoizado: si el objeto cambiara en cada render, los marcadores volverían a enganchar sus eventos
  const editor = useMemo<MapEditorHandlers | undefined>(
    () =>
      editing
        ? {
            onMapClick: addAt,
            onPinClick: pickPin,
            onPinMoved: movePin,
            draggablePins: true,
            selectedPinId,
          }
        : undefined,
    [editing, addAt, pickPin, movePin, selectedPinId],
  );

  const toggleFog = () => {
    setFogMode((current) => !current);
    setAsPlayer(false);
    setEditing(false);
    setError(null);
  };

  const hint = editing ? es.maps.editor.hint : fogPainting ? es.maps.fog.hint : null;

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {tools && hint && <p className="text-wiki-muted hidden px-4 pb-1 text-xs md:block">{hint}</p>}
      <div className="flex min-h-0 flex-1">
        <div className="relative min-w-0 flex-1">
          <MapViewer
            data={data}
            worldSlug={worldSlug}
            backTo={backTo}
            height="100%"
            frameless
            editor={editor}
            fog={fog}
            paint={fogPainting ? fogEditor.paint : undefined}
          />
          {/* Editar y la niebla son solo de escritorio: en el celular no hay cápsula */}
          {tools && (
            <GmCapsule label={es.maps.capsule} placement="overlay" className="max-md:hidden">
              <button
                type="button"
                aria-pressed={editing}
                onClick={() => {
                  setEditing((current) => !current);
                  setFogMode(false);
                  setAsPlayer(false);
                  setError(null);
                }}
                className={capsuleButton}
              >
                <PencilSimpleIcon size={16} aria-hidden /> {editing ? es.maps.done : es.maps.edit}
              </button>
              {fogAvailable && (
                <button
                  type="button"
                  aria-pressed={fogActive}
                  onClick={toggleFog}
                  className={capsuleButton}
                >
                  <CloudFogIcon size={16} aria-hidden />{" "}
                  {fogActive ? es.maps.fog.buttonDone : es.maps.fog.button}
                </button>
              )}
              {fogPainting && (
                <button
                  type="button"
                  aria-pressed={asPlayer}
                  title={es.maps.fog.asPlayerHint}
                  onClick={() => setAsPlayer((current) => !current)}
                  className={capsuleButton}
                >
                  <EyeIcon size={16} aria-hidden /> {es.maps.fog.asPlayer}
                </button>
              )}
            </GmCapsule>
          )}
        </div>
        {fogActive && tools && (
          <div className="hidden min-h-0 w-[22rem] shrink-0 md:block">
            <FogPanel
              state={fogPanelState}
              playthroughName={fogView.editable?.playthroughName ?? null}
              tool={fogEditor.tool}
              brushSize={fogEditor.brushSize}
              bounds={fogEditor.bounds}
              canUndo={fogEditor.canUndo}
              busy={fogEditor.busy}
              error={fogEditor.error}
              onTool={fogEditor.setTool}
              onBrushSize={fogEditor.setBrushSize}
              onEnable={() => void fogEditor.enable()}
              onDisable={() => void fogEditor.disable()}
              onRevealAll={() => void fogEditor.revealAll()}
              onHideAll={() => void fogEditor.hideAll()}
              onUndo={() => void fogEditor.undo()}
            />
          </div>
        )}
        {editing && tools && (
          <div className="hidden min-h-0 w-[22rem] shrink-0 md:block">
            <MapEditorPanel
              data={data}
              worldSlug={worldSlug}
              tools={tools}
              tab={tab}
              onTab={setTab}
              selectedPinId={selectedPinId}
              onSelectPin={setSelectedPinId}
              canvasError={error}
            />
          </div>
        )}
      </div>
    </div>
  );
}
