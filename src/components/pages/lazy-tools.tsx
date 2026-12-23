"use client";

import dynamic from "next/dynamic";

// Lo que solo usa quien edita, en archivos aparte: quien lee no los baja (T8, NFR-02). El servidor los dibuja igual que
// siempre; solo cambia cuándo llega su código. Importarlos desde una pantalla del servidor los metería a todos juntos.

export const BlockEditor = dynamic(() =>
  import("@/components/editor/block-editor").then((module) => module.BlockEditor),
);
export const InfoboxEditor = dynamic(() =>
  import("@/components/infobox/infobox-editor").then((module) => module.InfoboxEditor),
);
export const PageCapsule = dynamic(() =>
  import("@/components/pages/page-header-tools").then((module) => module.PageCapsule),
);
export const PageIconButton = dynamic(() =>
  import("@/components/pages/page-header-tools").then((module) => module.PageIconButton),
);
export const CollectionToggle = dynamic(() =>
  import("@/components/collections/collection-toggle").then((module) => module.CollectionToggle),
);
export const CollectionView = dynamic(() =>
  import("@/components/collections/collection-view").then((module) => module.CollectionView),
);
export const AliasesForm = dynamic(() =>
  import("@/components/pages/aliases-form").then((module) => module.AliasesForm),
);
export const CreatePageForm = dynamic(() =>
  import("@/components/pages/create-page-form").then((module) => module.CreatePageForm),
);
export const MovePageForm = dynamic(() =>
  import("@/components/pages/move-page-form").then((module) => module.MovePageForm),
);
export const RenamePageForm = dynamic(() =>
  import("@/components/pages/rename-page-form").then((module) => module.RenamePageForm),
);
export const TrashPageButton = dynamic(() =>
  import("@/components/pages/trash-page-button").then((module) => module.TrashPageButton),
);
export const AddToTimeline = dynamic(() =>
  import("@/components/timeline/add-from-page").then((module) => module.AddToTimeline),
);
export const ExpansionSelect = dynamic(() =>
  import("@/components/expansions/expansion-select").then((module) => module.ExpansionSelect),
);
export const ScopeSelect = dynamic(() =>
  import("@/components/pages/scope-select").then((module) => module.ScopeSelect),
);
export const DefaultTemplateSelect = dynamic(() =>
  import("@/components/templates/default-template-select").then(
    (module) => module.DefaultTemplateSelect,
  ),
);
export const DraftBar = dynamic(() =>
  import("@/components/templates/draft-bar").then((module) => module.DraftBar),
);
export const SaveAsTemplate = dynamic(() =>
  import("@/components/templates/save-as-template").then((module) => module.SaveAsTemplate),
);
export const SectionControls = dynamic(() =>
  import("@/components/journals/journal-forms").then((module) => module.SectionControls),
);
