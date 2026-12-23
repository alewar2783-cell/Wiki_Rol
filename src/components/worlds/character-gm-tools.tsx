import Link from "next/link";
import { InviteLink } from "@/components/settings/invite-link";
import { es } from "@/i18n/es";
import { getPublicEnv } from "@/lib/env";
import { sheetImportPath } from "@/lib/sheet-path";
import { createCharacterInvite } from "@/server/actions/gm-characters";
import { revokeInvite } from "@/server/actions/invites";
import type { Participant } from "@/server/queries/worlds";
import { AssignPlayerForm } from "./assign-player-form";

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

  return (
    <>
      {players.length > 0 && (
        <AssignPlayerForm
          characterId={participant.characterId}
          playerUserId={participant.playerUserId}
          players={players}
        />
      )}

      {free && (
        <div className="flex flex-wrap items-center gap-2">
          <form action={createCharacterInvite}>
            <input type="hidden" name="characterId" value={participant.characterId} />
            <button type="submit" className="btn btn-sm">
              {invite ? texts.newLink : texts.invitePlayer}
            </button>
          </form>
          {participant.sheetId && (
            <Link
              href={sheetImportPath(worldSlug, participant.sheetId)}
              className="btn btn-sm max-md:min-h-11"
            >
              {texts.importSheet}
            </Link>
          )}
        </div>
      )}

      {free && invite && (
        <section aria-label={texts.linkTitle} className="flex flex-col gap-1.5">
          <p className="text-[12.5px]">
            <span className="text-wiki-soft font-semibold">{texts.linkTitle}</span>{" "}
            {invite.expiresAt && (
              <span className="text-wiki-muted">
                {texts.expires(new Date(invite.expiresAt).toLocaleDateString("es"))}
              </span>
            )}
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <InviteLink
              url={`${getPublicEnv().siteUrl}/unirse/${invite.code}`}
              name={participant.characterName}
            >
              <form action={revokeInvite}>
                <input type="hidden" name="inviteId" value={invite.id} />
                <button type="submit" className="btn btn-sm btn-quiet text-wiki-danger">
                  {texts.revoke}
                </button>
              </form>
            </InviteLink>
          </div>
          <p className="text-wiki-muted text-[12.5px]">{texts.linkHint}</p>
        </section>
      )}
    </>
  );
}
