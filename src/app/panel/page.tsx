import type { Metadata } from "next";
import Image from "next/image";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { AvatarUploader } from "@/components/profile/avatar-uploader";
import { AppShell } from "@/components/shell/app-shell";
import { es } from "@/i18n/es";
import { signOut } from "@/server/actions/auth";
import { getCurrentProfile } from "@/server/queries/profile";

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
        <form action={signOut}>
          <button
            type="submit"
            className="border-wiki-border text-wiki-muted hover:text-wiki-text rounded-wiki border px-3 py-2 text-sm"
          >
            {es.auth.signOut}
          </button>
        </form>
      </section>

      <section>
        <h2 className="mb-2 text-lg font-bold">{es.panel.worldsTitle}</h2>
        <p className="border-wiki-border text-wiki-muted rounded-wiki border border-dashed p-6 text-center">
          {es.panel.worldsEmpty}
        </p>
      </section>
    </div>
  );
}
