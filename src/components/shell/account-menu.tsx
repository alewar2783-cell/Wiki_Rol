"use client";

import { useSignOut } from "@/components/auth/use-sign-out";
import { BrainIcon } from "@/components/icons/brain";
import { DownloadSimpleIcon } from "@/components/icons/download-simple";
import { SignOutIcon } from "@/components/icons/sign-out";
import { AppearanceControls } from "@/components/profile/appearance";
import { AvatarUploader } from "@/components/profile/avatar-uploader";
import { ThemePrefs } from "@/components/profile/theme-prefs";
import { AGENTS_MENU } from "@/i18n/agents-menu";
import { es } from "@/i18n/es";
import { OFFLINE_MENU } from "@/i18n/offline-menu";
import { Avatar } from "./avatar";
import { Menu, MenuLabel, MenuOption, MenuSeparator } from "./ui";

/** «Cuenta» fuera de un mundo (el hub): quién sos, cómo ves la app y salir. Adentro va ProfileOptions, que suma tus mundos. */
export function AccountMenu({
  profile,
  offline,
}: {
  /** Juega en algún mundo: puede guardar lo suyo para usarlo sin internet (T6a). Al GM no se le ofrece. */
  offline: boolean;
  profile: {
    id: string;
    name: string;
    avatarUrl: string | null;
    email: string | null;
    useWorldThemes: boolean;
    personalTheme: string | null;
  };
}) {
  const { pending, run } = useSignOut(profile.id);
  return (
    <Menu
      label={es.shell.account}
      align="right"
      keepOpen
      width="w-80"
      triggerClass="hover:bg-wiki-hover aria-expanded:bg-wiki-hover grid size-9 place-items-center rounded-full max-md:size-11"
      trigger={<Avatar profile={profile} size={30} />}
    >
      <div className="flex items-center gap-3 px-2.5 py-2">
        <Avatar profile={profile} size={48} />
        <div className="min-w-0 flex-1">
          <p className="truncate text-base font-bold">{profile.name}</p>
          {profile.email && (
            <p className="text-wiki-muted truncate text-[12.5px]">{profile.email}</p>
          )}
          <AvatarUploader />
        </div>
      </div>
      <MenuSeparator />
      <MenuLabel>{es.profile.preferences}</MenuLabel>
      <ThemePrefs useWorldThemes={profile.useWorldThemes} personalTheme={profile.personalTheme} />
      <AppearanceControls />
      {offline && (
        <MenuOption icon={DownloadSimpleIcon} href="/sin-internet">
          {OFFLINE_MENU}
        </MenuOption>
      )}
      <MenuOption icon={BrainIcon} href="/conectar-ia">
        {AGENTS_MENU}
      </MenuOption>
      <MenuSeparator />
      <MenuOption icon={SignOutIcon} onClick={run} disabled={pending}>
        {es.auth.signOut}
      </MenuOption>
    </Menu>
  );
}
