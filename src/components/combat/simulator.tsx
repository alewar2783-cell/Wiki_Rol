"use client";

import { useState } from "react";
import { validateFight } from "@/engines/combat/rolleandou/fight";
import type { CombatAbility } from "@/engines/combat/ability";
import type { Combatant } from "@/engines/combat/types";
import { es } from "@/i18n/es";
import { loadCombatant } from "@/server/actions/combat";
import type { RosterEntry } from "@/server/queries/combat";
import { CombatantEditor } from "./combatant-editor";
import {
  addCombatants,
  addSide,
  blankNameProblem,
  type CombatantTemplate,
  initialSetup,
  mergeWarnings,
  removeCombatant,
  removeSide,
  renameSide,
  type SetupState,
  updateCombatant,
} from "./setup-state";
import { newSeed } from "./run-state";
import { RunView } from "./run-view";
import { type RunMode, SetupView } from "./setup-view";

const newId = () => crypto.randomUUID();

/** El simulador: guarda el armado en el cliente y conecta la pantalla con la carga de fichas. Nunca escribe en la base. */
export function Simulator({
  worldSlug,
  roster,
  catalog = [],
  catalogWarnings = [],
}: {
  worldSlug: string;
  roster: RosterEntry[];
  /** Las habilidades del catálogo con datos de combate, para sumar a un combatiente. */
  catalog?: CombatAbility[];
  /** Los avisos de las habilidades del catálogo que no se pudieron leer. */
  catalogWarnings?: string[];
}) {
  const [warnings, setWarnings] = useState<string[]>([]);
  const [setup, setSetup] = useState<SetupState>(() => initialSetup(newId));
  const [editingId, setEditingId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [run, setRun] = useState<{ mode: RunMode; combatants: Combatant[]; seed: number } | null>(
    null,
  );
  const [runError, setRunError] = useState<string | null>(null);

  // El motor revalida antes de correr: si no vale, se muestra su mensaje y no se corre
  const startRun = (mode: RunMode, combatants: Combatant[]) => {
    const problem = blankNameProblem(setup) ?? validateFight(combatants);
    if (problem) {
      setRunError(es.combat.run.invalid(problem));
      return;
    }
    setRunError(null);
    setRun({ mode, combatants, seed: newSeed() });
  };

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
    setWarnings((current) => [...new Set([...current, ...result.warnings])]);
    setSetup((current) => addCombatants(current, sideId, result.combatant, count, newId));
  };

  const addQuick = (sideId: string, template: CombatantTemplate) =>
    setSetup((current) => addCombatants(current, sideId, template, 1, newId));

  const editing = setup.sides.flatMap((s) => s.combatants).find((c) => c.id === editingId);

  if (run) {
    // Volver a armar solo cierra la corrida: el armado vive acá y no se toca
    const sideNames = Object.fromEntries(
      setup.sides.map((side, i) => [i, side.name.trim() || es.combat.log.summary.sideFallback(i)]),
    );
    return (
      <RunView
        key={run.seed}
        mode={run.mode}
        combatants={run.combatants}
        seed={run.seed}
        sideNames={sideNames}
        onBack={() => setRun(null)}
      />
    );
  }

  return (
    <>
      <SetupView
        state={setup}
        roster={roster}
        busy={busy}
        error={error}
        warnings={mergeWarnings(catalogWarnings, warnings)}
        onAddSide={() => setSetup((current) => addSide(current, newId))}
        onRemoveSide={(sideId) => setSetup((current) => removeSide(current, sideId))}
        onRenameSide={(sideId, name) => setSetup((current) => renameSide(current, sideId, name))}
        onAddFromRoster={addFromRoster}
        onAddQuick={addQuick}
        onRemoveCombatant={(id) => setSetup((current) => removeCombatant(current, id))}
        onEdit={setEditingId}
        onRun={startRun}
      />
      {runError && (
        <p role="alert" className="text-wiki-danger text-sm">
          {runError}
        </p>
      )}
      {editing && (
        <CombatantEditor
          combatant={editing}
          onChange={(next) => setSetup((current) => updateCombatant(current, next))}
          onClose={() => setEditingId(null)}
          catalog={catalog}
          otherNames={setup.sides
            .flatMap((s) => s.combatants)
            .filter((c) => c.id !== editing.id)
            .map((c) => c.name.trim())}
        />
      )}
    </>
  );
}
