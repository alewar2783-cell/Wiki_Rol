import type { Metadata } from "next";
import { ArrowCounterClockwiseIcon } from "@/components/icons/arrow-counter-clockwise";
import { TrashIcon } from "@/components/icons/trash";
import Image from "next/image";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { SignOutButton } from "@/components/auth/sign-out-button";
import { AvatarUploader } from "@/components/profile/avatar-uploader";
import { ThemePrefs } from "@/components/profile/theme-prefs";
import { ConfirmButton } from "@/components/pages/confirm-button";
import { AppShell } from "@/components/shell/app-shell";
import { HubView } from "@/components/worlds/hub-view";
import { JoinByLink } from "@/components/worlds/join-by-link";
import { es } from "@/i18n/es";
import { purgeWorld, restoreWorld } from "@/server/actions/trash";
import { getCurrentProfile } from "@/server/queries/profile";
import { getTrashedWorlds } from "@/server/queries/trash";
import { listHubWorlds } from "@/server/queries/hub";
import { getThemePrefs } from "@/server/queries/theme";
import { buildThemeCss } from "@/lib/theme/css";
import { presetToTheme, THEME_PRESETS } from "@/lib/theme/presets";

export const metadata: Metadata = { title: `${es.hub.title} — ${es.app.name}` };

// La entrada: el hub «¿Adónde ir?» con los mundos de la persona (sistema de diseño v2) y, abajo, su cuenta y la
// papelera. Con Cache Components, todo lo que lee la sesión (cookies) va dentro de un <Suspense> (STRUCTURE ADR-012).
export default function PanelPage() {
  return (
    <AppShell>
      <Suspense fallback={<p className="text-wiki-muted text-center">{es.panel.loading}</p>}>
        <Hub />
      </Suspense>
    </AppShell>
  );
}

async function Hub() {
  const profile = await getCurrentProfile();
  if (!profile) {
    // Sin sesión: de vuelta a la portada
    redirect("/");
  }
  const [worlds, themePrefs] = await Promise.all([listHubWorlds(), getThemePrefs()]);
  // El hub no es de ningún mundo: solo se ve con «Tu tema» si la persona apagó los temas de cada mundo
  const personal = themePrefs.useWorldThemes
    ? null
    : (THEME_PRESETS.find((preset) => preset.id === themePrefs.personalTheme) ?? null);

  return (
    <>
      {personal && (
        <style dangerouslySetInnerHTML={{ __html: buildThemeCss(presetToTheme(personal), "") }} />
      )}
      <HubView
        worlds={worlds}
        joinForm={<JoinByLink />}
        footer={
          <div className="mt-6 flex w-full flex-col gap-4">
            <section aria-label={es.hub.account} className="wiki-glass flex items-center gap-3 p-3">
              {profile.avatarUrl ? (
                // unoptimized: las fotos vienen con URL firmada temporal; no pasan por el optimizador
                <Image
                  src={profile.avatarUrl}
                  alt=""
                  width={40}
                  height={40}
                  unoptimized
                  className="size-10 rounded-full object-cover"
                />
              ) : (
                <div className="bg-wiki-selected text-wiki-text grid size-10 place-items-center rounded-full text-lg font-bold">
                  {profile.displayName.charAt(0)}
                </div>
              )}
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-bold">{profile.displayName}</p>
                {profile.email && (
                  <p className="text-wiki-muted truncate text-xs">{profile.email}</p>
                )}
                <AvatarUploader />
              </div>
              <SignOutButton />
            </section>
            <section aria-label={es.theme.personal.title} className="wiki-glass p-1.5">
              <ThemePrefs
                useWorldThemes={themePrefs.useWorldThemes}
                personalTheme={themePrefs.personalTheme}
              />
            </section>
            <TrashedWorlds />
          </div>
        }
      />
    </>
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
