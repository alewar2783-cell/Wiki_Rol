import type { Metadata } from "next";
import { ArrowCounterClockwiseIcon } from "@/components/icons/arrow-counter-clockwise";
import { CrownIcon } from "@/components/icons/crown";
import { PlusIcon } from "@/components/icons/plus";
import { TrashIcon } from "@/components/icons/trash";
import Image from "next/image";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { SignOutButton } from "@/components/auth/sign-out-button";
import { AvatarUploader } from "@/components/profile/avatar-uploader";
import { ConfirmButton } from "@/components/pages/confirm-button";
import { AppShell } from "@/components/shell/app-shell";
import { es } from "@/i18n/es";
import { purgeWorld, restoreWorld } from "@/server/actions/trash";
import { getCurrentProfile } from "@/server/queries/profile";
import { getTrashedWorlds } from "@/server/queries/trash";
import { listMyWorlds } from "@/server/queries/worlds";

export const metadata: Metadata = { title: `${es.panel.title} — ${es.app.name}` };

// El panel del usuario. Con Cache Components, todo lo que lee la sesión (cookies)
// tiene que ir dentro de un <Suspense> (STRUCTURE ADR-012).
export default function PanelPage() {
  return (
    <AppShell>
      <div className="mx-auto max-w-2xl">
        <h1 className="font-display text-wiki-accent mb-6 text-3xl font-bold">{es.panel.title}</h1>
        <Suspense fallback={<p className="text-wiki-muted">{es.panel.loading}</p>}>
          <Welcome />
        </Suspense>
      </div>
    </AppShell>
  );
}

async function Welcome() {
  const profile = await getCurrentProfile();
  if (!profile) {
    // Sin sesión: de vuelta a la portada
    redirect("/");
  }

  return (
    <div className="flex flex-col gap-6">
      <section className="border-wiki-border bg-wiki-panel rounded-wiki flex items-center gap-4 border p-4">
        {profile.avatarUrl ? (
          // unoptimized: las fotos vienen con URL firmada temporal; no pasan por el optimizador
          <Image
            src={profile.avatarUrl}
            alt=""
            width={56}
            height={56}
            unoptimized
            className="border-wiki-accent size-14 rounded-full border-2 object-cover"
          />
        ) : (
          <div className="border-wiki-accent bg-wiki-header text-wiki-accent flex size-14 items-center justify-center rounded-full border-2 text-2xl font-bold">
            {profile.displayName.charAt(0)}
          </div>
        )}
        <div className="min-w-0 flex-1">
          <p className="text-wiki-muted text-sm">{es.panel.greeting}</p>
          <p className="truncate text-xl font-bold">{profile.displayName}</p>
          {profile.email && <p className="text-wiki-muted truncate text-sm">{profile.email}</p>}
          <AvatarUploader />
        </div>
        <SignOutButton />
      </section>

      <section className="flex flex-col gap-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-lg font-bold">{es.panel.worldsTitle}</h2>
          <Link
            href="/mundos/nuevo"
            className="bg-wiki-accent text-wiki-bg rounded-wiki flex items-center gap-1 px-3 py-2 text-sm font-bold hover:brightness-110"
          >
            <PlusIcon size={16} />
            {es.worlds.create}
          </Link>
        </div>
        <WorldList />
      </section>

      <TrashedWorlds />
    </div>
  );
}

const dateFormat = new Intl.DateTimeFormat("es", { dateStyle: "long" });

// FP.3: mis mundos en la papelera (solo sale si hay alguno)
async function TrashedWorlds() {
  const worlds = await getTrashedWorlds();
  if (worlds.length === 0) return null;
  return (
    <section className="flex flex-col gap-2">
      <h2 className="flex items-center gap-2 text-lg font-bold">
        <TrashIcon size={18} /> {es.trash.worldsTitle}
      </h2>
      <ul className="border-wiki-border bg-wiki-panel rounded-wiki divide-wiki-border divide-y border">
        {worlds.map((world) => (
          <li key={world.id} className="flex flex-wrap items-center gap-3 p-3">
            <div className="min-w-0 flex-1">
              <p className="truncate font-bold">{world.name}</p>
              <p className="text-wiki-muted text-xs">
                {es.pages.trashPurgeOn} {dateFormat.format(new Date(world.purgeAt))}
              </p>
            </div>
            <form action={restoreWorld}>
              <input type="hidden" name="id" value={world.id} />
              <button
                type="submit"
                className="border-wiki-accent text-wiki-accent rounded-wiki flex items-center gap-1 border px-2 py-1 text-xs font-bold"
              >
                <ArrowCounterClockwiseIcon size={12} /> {es.pages.restore}
              </button>
            </form>
            <form action={purgeWorld}>
              <input type="hidden" name="id" value={world.id} />
              <ConfirmButton
                message={es.trash.confirmPurgeAll}
                className="text-wiki-danger text-xs hover:underline"
              >
                {es.pages.purge}
              </ConfirmButton>
            </form>
          </li>
        ))}
      </ul>
    </section>
  );
}

async function WorldList() {
  const worlds = await listMyWorlds();
  if (worlds.length === 0) {
    return (
      <p className="border-wiki-border text-wiki-muted rounded-wiki border border-dashed p-6 text-center">
        {es.panel.worldsEmpty}
      </p>
    );
  }
  return (
    <ul className="grid gap-3 sm:grid-cols-2">
      {worlds.map((world) => (
        <li key={world.id}>
          <Link
            href={`/w/${world.slug}`}
            className="border-wiki-border bg-wiki-panel rounded-wiki hover:border-wiki-accent flex h-full flex-col gap-1 border p-4"
          >
            <span className="flex items-center justify-between gap-2">
              <span className="font-display text-wiki-accent text-lg font-bold">{world.name}</span>
              <span className="text-wiki-muted flex items-center gap-1 text-xs">
                {world.myRole === "gm" && <CrownIcon size={12} className="text-wiki-accent" />}
                {world.myRole === "gm" ? es.worlds.roleGm : es.worlds.rolePlayer}
              </span>
            </span>
            {world.description && (
              <span className="text-wiki-muted line-clamp-2 text-sm">{world.description}</span>
            )}
          </Link>
        </li>
      ))}
    </ul>
  );
}
