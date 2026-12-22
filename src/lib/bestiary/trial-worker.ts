import { rolleandou } from "@/engines/combat/rolleandou/fight";
import { runFight } from "@/engines/combat/system";
import { addResult, emptyTally, seedFor } from "@/lib/combat/compare";
import type { TrialRequest } from "./trial";

// Corre las peleas de prueba en otro hilo y avisa después de cada una. Cancelar es terminar el worker.

self.onmessage = ({ data }: MessageEvent<TrialRequest>) => {
  const tally = emptyTally();
  for (let index = 0; index < data.total; index++) {
    const seed = seedFor(data.seed, index);
    addResult(tally, data.combatants, runFight(rolleandou, { combatants: data.combatants, seed }));
    self.postMessage(tally);
  }
};
