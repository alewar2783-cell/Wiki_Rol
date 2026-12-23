"use client";

import { useActionState } from "react";
import { settingsSelect } from "@/components/settings/parts";
import { es } from "@/i18n/es";
import { assignCharacterPlayer } from "@/server/actions/gm-characters";

const texts = es.gmCharacters;

/** Elegir quién juega un personaje. Puede fallar si en la partida ya hay otro con ese nombre: se dice acá mismo. */
export function AssignPlayerForm({
  characterId,
  playerUserId,
  players,
}: {
  characterId: string;
  playerUserId: string | null;
  players: { userId: string; displayName: string }[];
}) {
  const [state, action, pending] = useActionState(assignCharacterPlayer, { error: null });
  return (
    <form action={action} className="flex flex-wrap items-center gap-2">
      <input type="hidden" name="characterId" value={characterId} />
      <label className="flex min-w-0 items-center gap-2 text-[12.5px]">
        <span className="text-wiki-soft font-semibold">{texts.assignLabel}</span>
        <select
          key={playerUserId ?? ""}
          name="userId"
          defaultValue={playerUserId ?? ""}
          className={settingsSelect}
        >
          <option value="">{texts.assignNone}</option>
          {players.map((player) => (
            <option key={player.userId} value={player.userId}>
              {player.displayName}
            </option>
          ))}
        </select>
      </label>
      <button type="submit" disabled={pending} className="btn btn-sm">
        {playerUserId === null ? texts.assign : texts.change}
      </button>
      {state.error && (
        <p role="alert" className="text-wiki-danger w-full text-xs">
          {state.error}
        </p>
      )}
    </form>
  );
}
