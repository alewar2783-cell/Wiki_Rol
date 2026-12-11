"use client";

import { useState } from "react";
import { VisibilityPicker } from "@/components/visibility/visibility-picker";
import { es } from "@/i18n/es";
import { lineWarning } from "@/lib/timeline/form";
import type { EventVisibility } from "@/lib/timeline/types";
import type { AudienceGroups, VisibilityValue } from "@/lib/visibility";
import { setEventsVisibility } from "@/server/actions/timelines";
import { button, primary } from "./styles";
import { useTimelineRun } from "./use-timeline-run";

const text = es.timeline.edit;

// «Quién lo ve» de todos los eventos marcados en la Lista, de una vez.
export function BulkVisibility({
  worldSlug,
  ids,
  groups,
  lineVisibility,
  onApplied,
  onClear,
}: {
  worldSlug: string;
  ids: string[];
  groups: AudienceGroups;
  lineVisibility: EventVisibility | undefined;
  /** Se mandó el cambio; aunque falle, una parte puede haber quedado guardada. */
  onApplied?: ((ids: string[]) => void) | undefined;
  onClear: () => void;
}) {
  const [value, setValue] = useState<VisibilityValue>({ visibility: "gm", visibleTo: [] });
  const { run, error, pending } = useTimelineRun();

  const apply = async () => {
    const saved = await run(() => setEventsVisibility({ worldSlug, ids, ...value }));
    onApplied?.(ids);
    if (saved) onClear();
  };

  const warning = lineWarning(lineVisibility, value.visibility);

  return (
    <section
      aria-label={text.marked(ids.length)}
      className="border-wiki-border bg-wiki-panel rounded-wiki flex flex-col gap-2 border p-3 text-sm"
    >
      <h2 className="font-bold">{text.marked(ids.length)}</h2>
      <VisibilityPicker
        value={value}
        groups={groups}
        inheritLabel={text.inheritEvent}
        onChange={setValue}
      />
      {warning && (
        <p role="status" className="text-wiki-danger text-xs">
          {warning}
        </p>
      )}
      {error && (
        <p role="alert" className="text-wiki-danger text-xs">
          {error}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <button type="button" disabled={pending} onClick={() => void apply()} className={primary}>
          {pending ? text.saving : text.applyVisibility}
        </button>
        <button type="button" disabled={pending} onClick={onClear} className={button}>
          {text.clearMarks}
        </button>
      </div>
    </section>
  );
}
