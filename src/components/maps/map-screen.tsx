"use client";

import { Pencil } from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useMemo, useState } from "react";
import { es } from "@/i18n/es";
import { newPinInput, pinLimitReached, sanitizePoint } from "@/lib/maps/editor";
import { MAX_PINS } from "@/lib/maps/limits";
import type { MapData } from "@/lib/maps/types";
import type { FogViewer } from "@/server/queries/map-fog";
import { addPin, updatePin } from "@/server/actions/maps";
import { useFogLive, useFogRender } from "./use-fog-live";
import { type EditorTab, MapEditorPanel, type MapGmTools } from "./map-editor-panel";
import { DEFAULT_MAP_HEIGHT, type MapEditorHandlers, MapViewer } from "./map-viewer";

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
  const { view: fogView } = useFogLive({ worldSlug, mapId, initial: initialFog });
  // «Ver como jugador» del GM llega con las herramientas de niebla (aún no hay interruptor): siempre false
  const fog = useFogRender(fogView.fog, false);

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

  return (
    <div className="flex flex-col gap-2">
      {tools && (
        <div className="hidden min-h-8 items-center gap-3 md:flex">
          <button
            type="button"
            aria-pressed={editing}
            onClick={() => {
              setEditing((current) => !current);
              setError(null);
            }}
            className={`rounded-wiki inline-flex items-center gap-1 border px-3 py-1 text-sm ${
              editing
                ? "bg-wiki-accent text-wiki-bg border-wiki-accent font-bold"
                : "border-wiki-border bg-wiki-panel hover:bg-wiki-canvas"
            }`}
          >
            <Pencil size={14} aria-hidden /> {editing ? es.maps.done : es.maps.edit}
          </button>
          {editing && <p className="text-wiki-muted text-xs">{es.maps.editor.hint}</p>}
        </div>
      )}
      <div
        className={editing && tools ? "md:grid md:grid-cols-[minmax(0,1fr)_22rem] md:gap-3" : ""}
      >
        <MapViewer data={data} worldSlug={worldSlug} backTo={backTo} editor={editor} fog={fog} />
        {editing && tools && (
          <div className="hidden md:block" style={{ height: DEFAULT_MAP_HEIGHT }}>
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
