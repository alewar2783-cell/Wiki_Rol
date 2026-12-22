import { LinkIcon } from "@/components/icons/link";
import { es } from "@/i18n/es";
import { getPublicEnv } from "@/lib/env";
import { createInvite, revokeInvite } from "@/server/actions/invites";
import type { PlaythroughDetail } from "@/server/queries/worlds";
import { InviteLink } from "./invite-link";
import { Row } from "./parts";

const t = es.invites;

/** La invitación de una partida: copiar, mostrar, anular o crear. El enlace nunca se ve de entrada. */
export function InviteRow({
  worldId,
  playthrough,
  title,
}: {
  worldId: string;
  playthrough: Pick<PlaythroughDetail, "id" | "name" | "invite">;
  title: string;
}) {
  const { invite, name } = playthrough;
  return (
    <Row icon={LinkIcon} title={title} hint={invite ? t.uses(invite.uses) : t.noLink}>
      {invite ? (
        <InviteLink url={`${getPublicEnv().siteUrl}/unirse/${invite.code}`} name={name}>
          <form action={revokeInvite}>
            <input type="hidden" name="inviteId" value={invite.id} />
            <button
              type="submit"
              aria-label={t.revokeNamed(name)}
              className="btn btn-sm btn-quiet text-wiki-danger"
            >
              {t.revoke}
            </button>
          </form>
        </InviteLink>
      ) : (
        <form action={createInvite}>
          <input type="hidden" name="worldId" value={worldId} />
          <input type="hidden" name="playthroughId" value={playthrough.id} />
          <button type="submit" aria-label={t.createLinkFor(name)} className="btn btn-sm">
            {t.createLink}
          </button>
        </form>
      )}
    </Row>
  );
}
