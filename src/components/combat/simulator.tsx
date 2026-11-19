"use client";

import { useState } from "react";
import { es } from "@/i18n/es";
import type { Combatant } from "@/engines/combat/types";
import { loadCombatant } from "@/server/actions/combat";
import type { RosterEntry } from "@/server/queries/combat";
import { CombatantEditor } from "./combatant-editor";
import {
  addCombatants,
  addSide,
  type CombatantTemplate,
  initialSetup,
  removeCombatant,
  removeSide,
  renameSide,
  type SetupState,
  updateCombatant,
} from "./setup-state";
import { type RunMode, SetupView } from "./setup-view";

const newId = () => crypto.randomUUID();

/** El simulador: guarda el armado en el cliente y conecta la pantalla con la carga de fichas. Nunca escribe en la base. */
export function Simulator({ worldSlug, roster }: { worldSlug: string; roster: RosterEntry[] }) {
  const [setup, setSetup] = useState<SetupState>(() => initialSetup(newId));
  const [editingId, setEditingId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // TODO(Tarea 10): la corrida de la pelea (única o paso a paso); por ahora solo se guarda el modo y los combatientes
  const [, setRun] = useState<{ mode: RunMode; combatants: Combatant[] } | null>(null);

  const addFromRoster = async (sideId: string, sheetId: string, count: number) => {
    setBusy(true);
    setError(null);
    let result: Awaited<ReturnType<typeof loadCombatant>>;
    try {
      result = await loadCombatant({ worldSlug, sheetId });
    } catch {
      setError(es.sheets.errors.generic);
      return;
    } finally {
      setBusy(false);
    }
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setSetup((current) => addCombatants(current, sideId, result.combatant, count, newId));
  };

  const addQuick = (sideId: string, template: CombatantTemplate) =>
    setSetup((current) => addCombatants(current, sideId, template, 1, newId));

  const editing = setup.sides.flatMap((s) => s.combatants).find((c) => c.id === editingId);

  return (
    <>
      <SetupView
        state={setup}
        roster={roster}
        busy={busy}
        error={error}
        onAddSide={() => setSetup((current) => addSide(current, newId))}
        onRemoveSide={(sideId) => setSetup((current) => removeSide(current, sideId))}
        onRenameSide={(sideId, name) => setSetup((current) => renameSide(current, sideId, name))}
        onAddFromRoster={addFromRoster}
        onAddQuick={addQuick}
        onRemoveCombatant={(id) => setSetup((current) => removeCombatant(current, id))}
        onEdit={setEditingId}
        onRun={(mode, combatants) => setRun({ mode, combatants })}
      />
      {editing && (
        <CombatantEditor
          combatant={editing}
          onChange={(next) => setSetup((current) => updateCombatant(current, next))}
          onClose={() => setEditingId(null)}
          otherNames={setup.sides
            .flatMap((s) => s.combatants)
            .filter((c) => c.id !== editing.id)
            .map((c) => c.name.trim())}
        />
      )}
    </>
  );
}
