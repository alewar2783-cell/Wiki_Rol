"use client";

import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { rolleandou, validateFight } from "@/engines/combat/rolleandou/fight";
import { runFight } from "@/engines/combat/system";
import type { CombatAbility } from "@/engines/combat/ability";
import type { Combatant } from "@/engines/combat/types";
import { es } from "@/i18n/es";
import { esBestiary } from "@/i18n/bestiary";
import { esCombat } from "@/i18n/combat";
import { subscribeHandoff, takeHandoff } from "@/lib/combat/handoff";
import { fightSummary } from "@/lib/combat/log-text";
import {
  MAX_SAVED,
  parseSaved,
  readSaved,
  type SavedFight,
  savedKey,
  subscribeSaved,
  writeSaved,
} from "@/lib/combat/saved-fights";
import { loadCombatant } from "@/server/actions/combat";
import type { RosterEntry } from "@/server/queries/combat";
import { CombatantEditor } from "./combatant-editor";
import { CompareView, type VariantResult } from "./compare-view";
import {
  addCombatants,
  addSide,
  blankNameProblem,
  type CombatantTemplate,
  countCombatants,
  flattenSetup,
  initialSetup,
  mergeWarnings,
  receiveCreatures,
  removeCombatant,
  removeSide,
  renameSide,
  type SetupState,
  updateCombatant,
} from "./setup-state";
import { newSeed } from "./run-state";
import { RunView } from "./run-view";
import { SaveFight } from "./save-fight";
import { SavedView } from "./saved-view";
import { type SimTab, SimTabs } from "./sim-tabs";
import { type RunMode, SetupView } from "./setup-view";

const newId = () => crypto.randomUUID();

const sideNamesOf = (setup: SetupState): string[] =>
  setup.sides.map((side, i) => side.name.trim() || esCombat.log.summary.sideFallback(i));

/** El armado listo para el motor, o el mensaje de por qué no se puede correr. */
function fightOf(setup: SetupState, source: string): VariantResult {
  const combatants = flattenSetup(setup);
  const problem = blankNameProblem(setup) ?? validateFight(combatants);
  if (problem) return esCombat.run.invalid(problem);
  return { source, combatants, sideNames: sideNamesOf(setup) };
}

type Run = { n: number; mode: RunMode; combatants: Combatant[]; seed: number; setup: SetupState };

/** El simulador: guarda el armado en el cliente y conecta la pantalla con la carga de fichas. Nunca escribe en la base. */
export function Simulator({
  worldSlug,
  worldId,
  userId,
  roster,
  catalog = [],
  catalogWarnings = [],
}: {
  worldSlug: string;
  /** Con el usuario, separan las peleas guardadas en este navegador. */
  worldId: string;
  userId: string;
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
  const [run, setRun] = useState<Run | null>(null);
  const [runError, setRunError] = useState<string | null>(null);
  const [tab, setTab] = useState<SimTab>("setup");

  // Lo que manda el bestiario («Probar en el Simulador»): entra una sola vez, al mostrarse esta pantalla
  const [arrived, setArrived] = useState<string | null>(null);
  useEffect(() => {
    const receive = () => {
      const handoff = takeHandoff(worldId);
      if (!handoff) return;
      setSetup((current) => {
        const kept = handoff.replace ? 0 : countCombatants(current);
        const next = receiveCreatures(current, handoff, newId);
        const total = handoff.entries.reduce((sum, one) => sum + one.count, 0);
        setArrived(esBestiary.simulate.arrived(countCombatants(next) - kept, total));
        return next;
      });
      setEditingId(null);
      setRunError(null);
      setTab("setup");
    };
    receive();
    return subscribeHandoff(receive);
  }, [worldId]);

  const storageKey = savedKey(worldId, userId);
  const rawSaved = useSyncExternalStore(
    subscribeSaved,
    () => readSaved(storageKey),
    () => null,
  );
  const saved = useMemo(() => parseSaved(rawSaved), [rawSaved]);

  // El motor revalida antes de correr: si no vale, se muestra su mensaje y no se corre
  const startRun = (mode: RunMode, from: SetupState, seed = newSeed()) => {
    const fight = fightOf(from, "");
    if (typeof fight === "string") {
      setRunError(fight);
      return;
    }
    setRunError(null);
    setRun((last) => ({
      n: (last?.n ?? 0) + 1,
      mode,
      combatants: fight.combatants,
      seed,
      setup: from,
    }));
    setTab("fight");
  };

  /** Guarda una pelea (con su semilla y titular) o solo el armado; devuelve el error, si hubo. */
  const save = (name: string, from: SetupState, seed: number | null): string | null => {
    const t = esCombat.saved;
    // (se relee: otra pestaña pudo guardar mientras tanto)
    const list = parseSaved(readSaved(storageKey));
    if (list.length >= MAX_SAVED) return t.full(MAX_SAVED);
    let result: string | null = null;
    if (seed !== null) {
      const combatants = flattenSetup(from);
      const names = Object.fromEntries(combatants.map((c) => [c.id, c.name]));
      const fought = runFight(rolleandou, { combatants, seed });
      result = fightSummary(fought, names, { ...sideNamesOf(from) })[0] ?? null;
    }
    const entry: SavedFight = {
      id: newId(),
      name,
      savedAt: Date.now(),
      seed,
      result: result?.slice(0, 200) ?? null,
      setup: from,
    };
    return writeSaved(storageKey, [entry, ...list]) ? null : t.failed;
  };

  const open = (fight: SavedFight) => {
    setSetup(fight.setup);
    setWarnings([]);
    setEditingId(null);
    setRunError(null);
    setTab("setup");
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

  const defaultName = (from: SetupState) => sideNamesOf(from).join(esCombat.saved.versus);

  return (
    <div className="flex flex-col gap-4">
      <SimTabs tab={tab} onSelect={setTab} />

      {/* Armar, Pelea y Comparar quedan montadas: cambiar de pestaña no pierde nada */}
      <div hidden={tab !== "setup"} className={tab === "setup" ? "flex flex-col gap-4" : undefined}>
        {arrived && (
          <p role="status" className="text-wiki-muted text-sm">
            {arrived}
          </p>
        )}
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
          onRun={(mode) => startRun(mode, setup)}
        />
        {runError && (
          <p role="alert" className="text-wiki-danger text-sm">
            {runError}
          </p>
        )}
        {countCombatants(setup) > 0 && (
          <SaveFight
            label={esCombat.saved.saveSetup}
            defaultName={defaultName(setup)}
            onSave={(name) => save(name, setup, null)}
          />
        )}
      </div>

      <div hidden={tab !== "fight"} className={tab === "fight" ? "flex flex-col gap-4" : undefined}>
        {run ? (
          <>
            <RunView
              key={run.n}
              mode={run.mode}
              combatants={run.combatants}
              seed={run.seed}
              sideNames={{ ...sideNamesOf(run.setup) }}
              onBack={() => {
                setRun(null);
                setTab("setup");
              }}
            />
            <SaveFight
              key={`save-${run.n}`}
              label={esCombat.saved.save}
              defaultName={defaultName(run.setup)}
              onSave={(name) => save(name, run.setup, run.seed)}
            />
          </>
        ) : (
          <p className="text-wiki-muted text-sm">{esCombat.tabs.noFight}</p>
        )}
      </div>

      <div hidden={tab !== "compare"}>
        <CompareView
          saved={saved}
          current={() => fightOf(setup, esCombat.compare.current)}
          fromSaved={(fight) => fightOf(fight.setup, fight.name)}
        />
      </div>

      {tab === "saved" && (
        <>
          <SavedView
            saved={saved}
            onOpen={open}
            onReplay={(fight) => startRun("single", fight.setup, fight.seed ?? undefined)}
            onRemove={(id) =>
              writeSaved(
                storageKey,
                saved.filter((f) => f.id !== id),
              )
            }
          />
          {runError && (
            <p role="alert" className="text-wiki-danger text-sm">
              {runError}
            </p>
          )}
        </>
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
    </div>
  );
}
