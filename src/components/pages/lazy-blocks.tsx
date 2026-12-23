"use client";

import dynamic from "next/dynamic";

// Los bloques y secciones que no están en todas las páginas, en archivos aparte: solo baja su código la página que los tiene
// (T8, NFR-02). El servidor los dibuja igual que siempre.

export const CollectionEmbed = dynamic(() =>
  import("@/components/collections/collection-embed").then((module) => module.CollectionEmbed),
);
export const DungeonEmbed = dynamic(() =>
  import("@/components/dungeons/dungeon-embed").then((module) => module.DungeonEmbed),
);
export const MapEmbed = dynamic(() =>
  import("@/components/maps/map-embed").then((module) => module.MapEmbed),
);
export const UsableCounter = dynamic(() =>
  import("@/components/sheet/usable-sheet-blocks").then((module) => module.UsableCounter),
);
export const UsableProgress = dynamic(() =>
  import("@/components/sheet/usable-sheet-blocks").then((module) => module.UsableProgress),
);
export const UsableStatusList = dynamic(() =>
  import("@/components/sheet/usable-sheet-blocks").then((module) => module.UsableStatusList),
);
export const LocalGraphPanel = dynamic(() =>
  import("@/components/graph/local-graph-panel").then((module) => module.LocalGraphPanel),
);
export const PageLayers = dynamic(() =>
  import("@/components/layers/page-layers").then((module) => module.PageLayers),
);
export const NewSectionForm = dynamic(() =>
  import("@/components/journals/journal-forms").then((module) => module.NewSectionForm),
);
export const QuickNote = dynamic(() =>
  import("@/components/journals/journal-forms").then((module) => module.QuickNote),
);
export const ShareSection = dynamic(() =>
  import("@/components/journals/journal-forms").then((module) => module.ShareSection),
);
export const SharingBadge = dynamic(() =>
  import("@/components/journals/journal-forms").then((module) => module.SharingBadge),
);
export const Notebook = dynamic(() =>
  import("@/components/journals/notebook").then((module) => module.Notebook),
);
