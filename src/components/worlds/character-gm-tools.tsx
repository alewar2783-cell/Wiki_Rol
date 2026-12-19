import Link from "next/link";
import { CopyLinkButton } from "@/components/worlds/copy-link-button";
import { es } from "@/i18n/es";
import { getPublicEnv } from "@/lib/env";
import { revokeInvite } from "@/server/actions/invites";
import { assignCharacterPlayer, createCharacterInvite } from "@/server/actions/gm-characters";
import type { Participant } from "@/server/queries/worlds";

type Props = {
  worldSlug: string;
  participant: Participant;
  /** Los jugadores del mundo, para elegir a quién se le asigna. */
  players: { userId: string; displayName: string }[];
};

const texts = es.gmCharacters;

// Lo que el GM hace con un personaje (solo para el GM): importar su ficha mientras no tiene jugador,
// invitar a quien lo va a jugar y asignarlo o cambiarlo a mano.
export function CharacterGmTools({ worldSlug, participant, players }: Props) {
  if (!participant.characterId) return null;
  const free = participant.playerUserId === null;
  const invite = participant.characterInvite;
  const url = invite ? `${getPublicEnv().siteUrl}/unirse/${invite.code}` : null;

  return (
    <div className="border-wiki-border mt-1 flex w-full flex-col gap-1 border-l-2 pl-2 text-xs">
      {free && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <span className="text-wiki-muted">{texts.noPlayer}</span>
          {participant.sheetId && (
            <Link
              href={`/w/${worldSlug}/fichas/${participant.sheetId}/importar`}
              className="text-wiki-link hover:underline"
            >
              {texts.importSheet}
            </Link>
          )}
          <form action={createCharacterInvite}>
            <input type="hidden" name="characterId" value={participant.characterId} />
            <button type="submit" className="text-wiki-link hover:underline">
              {invite ? texts.newLink : texts.invitePlayer}
            </button>
          </form>
        </div>
      )}

      {free && invite && url && (
        <div className="flex flex-col gap-1">
          <p className="text-wiki-muted">{texts.linkTitle}</p>
          <code className="bg-wiki-bg rounded-wiki overflow-x-auto px-2 py-1">{url}</code>
          <div className="flex flex-wrap items-center gap-2">
            <CopyLinkButton value={url} />
            <form action={revokeInvite}>
              <input type="hidden" name="inviteId" value={invite.id} />
              <button type="submit" className="text-wiki-danger hover:underline">
                {texts.revoke}
              </button>
            </form>
            {invite.expiresAt && (
              <span className="text-wiki-muted">
                {texts.expires(new Date(invite.expiresAt).toLocaleDateString("es"))}
              </span>
            )}
          </div>
          <p className="text-wiki-muted">{texts.linkHint}</p>
        </div>
      )}

      {players.length > 0 && (
        <form action={assignCharacterPlayer} className="flex flex-wrap items-center gap-2">
          <input type="hidden" name="characterId" value={participant.characterId} />
          <label className="flex items-center gap-1">
            <span className="text-wiki-muted">{texts.assignLabel}</span>
            <select
              name="userId"
              defaultValue={participant.playerUserId ?? ""}
              className="border-wiki-border bg-wiki-bg rounded-wiki border px-1 py-0.5"
            >
              <option value="">{texts.assignNone}</option>
              {players.map((player) => (
                <option key={player.userId} value={player.userId}>
                  {player.displayName}
                </option>
              ))}
            </select>
          </label>
          <button type="submit" className="text-wiki-link hover:underline">
            {free ? texts.assign : texts.change}
          </button>
        </form>
      )}
    </div>
  );
}
