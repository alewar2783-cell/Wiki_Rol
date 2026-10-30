"use client";

import { useState, useTransition } from "react";
import { CounterBlock, ProgressBlock, StatusListBlock } from "@/components/sheet/sheet-blocks";
import type { Locked } from "@/engines/formula/evaluate";
import type { Result } from "@/engines/formula/parse";
import type { Counter, Progress, StatusItem } from "@/lib/sheet/sheet";
import { changeSheetValue } from "@/server/actions/sheets";

// La ficha de un jugador, usable (F5.5): sus contadores, barras y casillas responden al
// instante y se guardan con use_sheet_block. Cuando llega el valor guardado (o un cambio del
// GM en tiempo real), el servidor vuelve a dibujar la página y estos bloques empiezan de nuevo
// con él (la página les pone una key con su contenido).

/** Guarda un cambio; si falla, vuelve al valor anterior y explica por qué. */
function useSave(worldSlug: string, blockId: string) {
  const [error, setError] = useState<string | null>(null);
  const [saving, startSaving] = useTransition();
  const save = (change: { value: number } | { index: number; on: boolean }, undo: () => void) =>
    startSaving(async () => {
      setError(null);
      const outcome = await changeSheetValue({ worldSlug, blockId, change });
      if (!outcome.ok) {
        undo();
        setError(outcome.error);
      }
    });
  return { error, saving, save };
}

function Problem({ error }: { error: string | null }) {
  return error ? (
    <p role="alert" className="text-wiki-danger mt-1 text-xs">
      {error}
    </p>
  ) : null;
}

export function UsableCounter({
  worldSlug,
  blockId,
  counter,
}: {
  worldSlug: string;
  blockId: string;
  counter: Counter;
}) {
  const [value, setValue] = useState(counter.value);
  const { error, saving, save } = useSave(worldSlug, blockId);
  return (
    <div aria-busy={saving}>
      <CounterBlock
        counter={{ ...counter, value }}
        onChange={(next) => {
          const before = value;
          setValue(next);
          save({ value: next }, () => setValue(before));
        }}
      />
      <Problem error={error} />
    </div>
  );
}

export function UsableProgress({
  worldSlug,
  blockId,
  progress,
  max,
}: {
  worldSlug: string;
  blockId: string;
  progress: Progress;
  max: Result<number | Locked>;
}) {
  const [value, setValue] = useState(progress.value);
  const { error, saving, save } = useSave(worldSlug, blockId);
  return (
    <div aria-busy={saving}>
      <ProgressBlock
        progress={{ ...progress, value }}
        max={max}
        onChange={(next) => {
          const before = value;
          setValue(next);
          save({ value: next }, () => setValue(before));
        }}
      />
      <Problem error={error} />
    </div>
  );
}

export function UsableStatusList({
  worldSlug,
  blockId,
  items,
}: {
  worldSlug: string;
  blockId: string;
  items: StatusItem[];
}) {
  const [current, setCurrent] = useState(items);
  const { error, saving, save } = useSave(worldSlug, blockId);
  return (
    <div aria-busy={saving}>
      <StatusListBlock
        items={current}
        onToggle={(index) => {
          const before = current;
          const on = !current[index]?.on;
          setCurrent(current.map((item, at) => (at === index ? { ...item, on } : item)));
          save({ index, on }, () => setCurrent(before));
        }}
      />
      <Problem error={error} />
    </div>
  );
}
