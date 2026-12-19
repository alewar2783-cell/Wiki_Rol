"use client";

import { XIcon } from "@/components/icons/x";
import { useState, useTransition } from "react";
import type { PickedPage } from "@/components/maps/page-search";
import { es } from "@/i18n/es";
import type { GraphEdge } from "@/lib/graph/types";
import type { AudienceGroups } from "@/lib/visibility";
import { createManualLink, deleteManualLink, updateManualLink } from "@/server/actions/graph-edit";
import { ManualLinkFormView, type ManualLinkValue } from "./manual-link-form";

export type ManualLinkMode =
  | { kind: "new"; source: PickedPage; target: PickedPage }
  | { kind: "edit"; edge: GraphEdge; sourceTitle: string; targetTitle: string };

type Props = {
  worldSlug: string;
  mode: ManualLinkMode;
  groups: AudienceGroups;
  onClose: () => void;
  onSaved: () => void;
};

const text = es.graph.manual;

export function initialValue(mode: ManualLinkMode): ManualLinkValue {
  if (mode.kind === "new") {
    return {
      label: "",
      color: "gray",
      directed: false,
      visibility: { visibility: "gm", visibleTo: [] },
    };
  }
  const { edge } = mode;
  return {
    label: edge.label ?? "",
    color: edge.color ?? "gray",
    directed: edge.directed,
    visibility: edge.manage
      ? { visibility: edge.manage.visibility, visibleTo: edge.manage.visibleTo }
      : { visibility: "gm", visibleTo: [] },
  };
}

/** Identifica la conexión que se abre: al cambiar, el panel arranca de cero. */
export function panelKey(mode: ManualLinkMode): string {
  return mode.kind === "new"
    ? `new:${mode.source.id}:${mode.target.id}`
    : `edit:${mode.edge.manage?.linkId ?? mode.edge.id}`;
}

// El panel lateral para crear o editar una conexión manual. Se reinicia al abrir otra conexión.
export function ManualLinkPanel(props: Props) {
  return <ManualLinkPanelInner key={panelKey(props.mode)} {...props} />;
}

// Guarda el estado, llama a las acciones y avisa con onSaved() cuando salió bien.
function ManualLinkPanelInner({ worldSlug, mode, groups, onClose, onSaved }: Props) {
  const [value, setValue] = useState<ManualLinkValue>(() => initialValue(mode));
  const [swapped, setSwapped] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const manage = mode.kind === "edit" ? mode.edge.manage : null;
  const readOnly = mode.kind === "edit" && !manage;
  const linkId = manage?.linkId ?? null;

  const run = (action: () => Promise<{ ok: true } | { ok: false; error: string }>) => {
    setError(null);
    startTransition(async () => {
      const result = await action();
      if (result.ok) onSaved();
      else {
        setError(result.error);
        setConfirming(false);
      }
    });
  };

  const fields = {
    label: value.label.trim(),
    color: value.color,
    directed: value.directed,
    visibility: value.visibility.visibility,
    visibleTo: value.visibility.visibleTo,
  };

  const [from, to] =
    mode.kind === "new"
      ? [mode.source.title, mode.target.title]
      : swapped
        ? [mode.targetTitle, mode.sourceTitle]
        : [mode.sourceTitle, mode.targetTitle];

  return (
    <aside
      aria-label={mode.kind === "new" ? text.titleNew : text.titleEdit}
      className="border-wiki-border bg-wiki-canvas rounded-wiki flex flex-col gap-3 border p-3"
    >
      <header className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h2 className="font-semibold">{mode.kind === "new" ? text.titleNew : text.titleEdit}</h2>
          <p className="text-wiki-muted truncate text-xs">{text.between(from, to)}</p>
        </div>
        <button
          type="button"
          aria-label={text.close}
          title={text.close}
          onClick={onClose}
          className="text-wiki-muted hover:text-wiki-text"
        >
          <XIcon size={16} aria-hidden />
        </button>
      </header>

      {readOnly ? (
        <p className="text-wiki-muted text-sm">{text.readOnly}</p>
      ) : (
        <ManualLinkFormView
          value={value}
          groups={groups}
          pending={pending}
          error={error}
          onChange={(patch) => setValue((current) => ({ ...current, ...patch }))}
          onSubmit={() =>
            run(() =>
              mode.kind === "new"
                ? createManualLink(worldSlug, {
                    source: mode.source.id,
                    target: mode.target.id,
                    ...fields,
                  })
                : linkId === null
                  ? Promise.resolve({ ok: false as const, error: es.graph.errors.invalid })
                  : updateManualLink(worldSlug, linkId, {
                      ...fields,
                      ...(swapped ? { swap: true } : {}),
                    }),
            )
          }
          swapped={swapped}
          onSwap={mode.kind === "edit" ? () => setSwapped((current) => !current) : undefined}
          onDelete={mode.kind === "edit" ? () => setConfirming(true) : undefined}
          confirmingDelete={confirming}
          onCancelDelete={() => setConfirming(false)}
          onConfirmDelete={() =>
            run(() =>
              linkId === null
                ? Promise.resolve({ ok: false as const, error: es.graph.errors.invalid })
                : deleteManualLink(worldSlug, linkId),
            )
          }
        />
      )}
    </aside>
  );
}
