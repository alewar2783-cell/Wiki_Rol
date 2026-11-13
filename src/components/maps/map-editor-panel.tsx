"use client";

import { useState } from "react";
import { es } from "@/i18n/es";
import { type PinFormValue, pinFormValue } from "@/lib/maps/editor";
import type { MapData, MapPin } from "@/lib/maps/types";
import type { AudienceGroups } from "@/lib/visibility";
import { deletePin, setMapVisibility, updatePin } from "@/server/actions/maps";
import type { ExpansionOption } from "@/server/queries/expansions";
import type { MapEditedFlags, MapGmInfo } from "@/server/queries/maps";
import { AudienceField, ErrorLine, useEditorRun } from "./editor-parts";
import { LayerEditor } from "./layer-editor";
import { MapSettings } from "./map-settings";
import type { PickedPage } from "./page-search";
import { PinForm } from "./pin-form";

export type EditorTab = "pin" | "layers" | "settings";

/** Lo que el servidor le da al modo edición del GM (nada de esto llega a un jugador). */
export type MapGmTools = {
  info: MapGmInfo;
  /** F9a: si la imagen base y cada capa salieron del editor de imágenes («Volver a la original»). */
  edited: MapEditedFlags;
  groups: AudienceGroups;
  expansions: ExpansionOption[];
  /** Todos los mapas del mundo (para elegir destino; el formulario quita el propio). */
  maps: { id: string; name: string }[];
  /** Los títulos de las páginas a las que llevan los pines. */
  pageTitles: Record<string, string>;
};

type Props = {
  data: MapData;
  worldSlug: string;
  tools: MapGmTools;
  tab: EditorTab;
  onTab: (tab: EditorTab) => void;
  selectedPinId: string | null;
  onSelectPin: (pinId: string | null) => void;
  /** Un error de lo que se hizo sobre el mapa (poner o mover un pin). */
  canvasError: string | null;
};

const TABS: EditorTab[] = ["pin", "layers", "settings"];

function PinTab({
  pin,
  data,
  worldSlug,
  tools,
  pageTitle,
  onPickTitle,
  onSelectPin,
}: {
  pin: MapPin;
  data: MapData;
  worldSlug: string;
  tools: MapGmTools;
  pageTitle: string | null;
  onPickTitle: (page: PickedPage) => void;
  onSelectPin: (pinId: string | null) => void;
}) {
  const { run, error, pending } = useEditorRun();
  const value = pinFormValue(pin);
  const audience = tools.info.pins[pin.id] ?? { visibility: "gm" as const, visibleTo: [] };

  const change = (patch: Partial<PinFormValue>) => void run(() => updatePin(pin.id, patch));

  return (
    <div className="flex flex-col gap-4">
      <PinForm
        key={pin.id}
        worldSlug={worldSlug}
        currentMapId={data.id}
        maps={tools.maps}
        layers={data.layers}
        value={value}
        targetPageTitle={pageTitle}
        disabled={pending}
        onChange={change}
        onPickPage={(page) => {
          onPickTitle(page);
          void run(() => updatePin(pin.id, { targetPageId: page.id }));
        }}
        onDelete={async () => {
          if (!window.confirm(es.maps.editor.pin.deleteConfirm(pin.label))) return;
          if (await run(() => deletePin(pin.id))) onSelectPin(null);
        }}
      />
      <AudienceField
        key={`${pin.id}:${audience.visibility}:${audience.visibleTo.join(",")}`}
        value={audience}
        groups={tools.groups}
        inheritLabel={pin.layerId ? es.maps.editor.pin.inheritLayer : es.maps.editor.pin.inheritMap}
        save={(next) => setMapVisibility("pin", pin.id, next)}
      />
      <ErrorLine message={error} />
    </div>
  );
}

// El panel lateral del modo edición (solo GM, escritorio): el pin elegido, las capas y los ajustes del mapa.
export function MapEditorPanel({
  data,
  worldSlug,
  tools,
  tab,
  onTab,
  selectedPinId,
  onSelectPin,
  canvasError,
}: Props) {
  // Los títulos de páginas elegidas en esta sesión (los de antes los trae el servidor)
  const [picked, setPicked] = useState<Record<string, string>>({});
  const pin = selectedPinId ? (data.pins.find((item) => item.id === selectedPinId) ?? null) : null;
  const pageId = pin?.target.kind === "page" ? pin.target.pageId : null;
  const pageTitle = pageId ? (picked[pageId] ?? tools.pageTitles[pageId] ?? null) : null;

  return (
    <aside
      aria-label={es.maps.editor.panelLabel}
      className="border-wiki-border bg-wiki-panel rounded-wiki flex h-full min-h-0 flex-col border"
    >
      <div role="tablist" className="border-wiki-border flex border-b">
        {TABS.map((id) => (
          <button
            key={id}
            type="button"
            role="tab"
            id={`map-editor-tab-${id}`}
            aria-selected={tab === id}
            aria-controls="map-editor-tabpanel"
            onClick={() => onTab(id)}
            className={`flex-1 px-2 py-2 text-sm ${
              tab === id
                ? "border-wiki-accent text-wiki-accent border-b-2 font-bold"
                : "text-wiki-muted hover:text-wiki-text"
            }`}
          >
            {es.maps.editor.tabs[id]}
          </button>
        ))}
      </div>
      <div
        role="tabpanel"
        id="map-editor-tabpanel"
        aria-labelledby={`map-editor-tab-${tab}`}
        className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto p-3"
      >
        <ErrorLine message={canvasError} />
        {tab === "pin" &&
          (pin ? (
            <PinTab
              key={pin.id}
              pin={pin}
              data={data}
              worldSlug={worldSlug}
              tools={tools}
              pageTitle={pageTitle}
              onPickTitle={(page) =>
                setPicked((current) => ({ ...current, [page.id]: page.title }))
              }
              onSelectPin={onSelectPin}
            />
          ) : (
            <p className="text-wiki-muted text-sm">{es.maps.editor.noPin}</p>
          ))}
        {tab === "layers" && (
          <LayerEditor
            worldId={data.worldId}
            worldSlug={worldSlug}
            mapId={data.id}
            layers={data.layers}
            audiences={tools.info.layers}
            edited={tools.edited.layers}
            sizes={tools.edited.layerSizes}
            groups={tools.groups}
          />
        )}
        {tab === "settings" && (
          <MapSettings
            worldId={data.worldId}
            worldSlug={worldSlug}
            data={data}
            info={tools.info.map}
            baseEdited={tools.edited.baseEdited}
            groups={tools.groups}
            expansions={tools.expansions}
          />
        )}
      </div>
    </aside>
  );
}
