import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { AppShell } from "@/components/shell/app-shell";
import { ClaimForm } from "@/components/worlds/claim-form";
import { JoinForm } from "@/components/worlds/join-form";
import { es } from "@/i18n/es";
import { getCurrentProfile } from "@/server/queries/profile";
import { getInvitePreview } from "@/server/queries/worlds";

export const metadata: Metadata = { title: `${es.invites.joinTitle} — ${es.app.name}` };

// Página del enlace de invitación (/unirse/CODIGO).
export default function JoinPage(props: PageProps<"/unirse/[code]">) {
  return (
    <AppShell>
      <div className="mx-auto flex max-w-md flex-col gap-4 text-center">
        <Suspense fallback={<p className="text-wiki-muted">{es.panel.loading}</p>}>
          <JoinContent params={props.params} />
        </Suspense>
      </div>
    </AppShell>
  );
}

async function JoinContent({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;

  const profile = await getCurrentProfile();
  if (!profile) {
    return (
      <>
        <h1 className="font-display text-wiki-title text-3xl font-bold">{es.invites.joinTitle}</h1>
        <p className="text-wiki-muted">{es.invites.signInFirst}</p>
        <Link
          href={`/?next=${encodeURIComponent(`/unirse/${code}`)}`}
          className="bg-wiki-accent text-wiki-bg rounded-wiki px-4 py-3 font-bold hover:brightness-110"
        >
          {es.invites.signIn}
        </Link>
      </>
    );
  }

  const preview = await getInvitePreview(code);
  if (!preview) {
    return (
      <>
        <h1 className="font-display text-wiki-danger text-3xl font-bold">
          {es.invites.invalidTitle}
        </h1>
        <p className="text-wiki-muted">{es.invites.invalidBody}</p>
        <Link href="/panel" className="text-wiki-link underline-offset-4 hover:underline">
          {es.worlds.backToPanel}
        </Link>
      </>
    );
  }

  return (
    <>
      <h1 className="font-display text-wiki-title text-3xl font-bold">
        {preview.characterName ? es.gmCharacters.claimTitle : es.invites.joinTitle}
      </h1>
      <p className="text-wiki-muted">{es.invites.joinIntro}</p>
      <div className="border-wiki-border bg-wiki-panel rounded-wiki flex flex-col gap-1 border p-4">
        <p className="font-display text-wiki-title text-2xl font-bold">{preview.worldName}</p>
        <p className="text-sm">
          <span className="text-wiki-muted">{es.invites.joinCampaign}:</span> {preview.campaignName}
        </p>
        <p className="text-sm">
          <span className="text-wiki-muted">{es.invites.joinPlaythrough}:</span>{" "}
          {preview.playthroughName}
        </p>
      </div>

      {preview.characterName && !preview.isGm ? (
        <>
          <p className="text-wiki-muted">{es.gmCharacters.claimIntro}</p>
          <p className="font-display text-wiki-title text-2xl font-bold">{preview.characterName}</p>
          <ClaimForm code={code} />
        </>
      ) : preview.isGm || preview.alreadyInPlaythrough ? (
        <>
          <p className="text-wiki-muted">
            {preview.isGm ? es.invites.gmNote : es.invites.alreadyIn}
          </p>
          <Link
            href={`/w/${preview.worldSlug}`}
            className="text-wiki-link underline-offset-4 hover:underline"
          >
            {es.invites.goToWorld} →
          </Link>
        </>
      ) : (
        <JoinForm code={code} myCharacters={preview.myCharacters} />
      )}
    </>
  );
}
