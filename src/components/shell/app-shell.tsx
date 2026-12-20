import Link from "next/link";
import type { ReactNode } from "react";
import { UserCircleIcon } from "@/components/icons/user-circle";
import { es } from "@/i18n/es";

/** El marco de lo que está fuera de un mundo (el panel, crear uno, una invitación). Adentro va WorldShell. */
export function AppShell({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col">
      <header className="border-wiki-glass-line bg-wiki-glass-strong sticky top-0 z-20 flex h-13 items-center justify-between border-b px-4">
        <Link href="/panel" className="font-display text-wiki-title truncate text-lg font-bold">
          {es.app.name}
        </Link>
        <Link
          href="/panel"
          aria-label={es.shell.account}
          className="text-wiki-muted hover:text-wiki-text rounded-wiki grid size-11 place-items-center"
        >
          <UserCircleIcon size={24} />
        </Link>
      </header>
      {/* El mismo contenedor que un panel: los cortes `pane-…` de los componentes funcionan igual */}
      <main className="@container/panel min-w-0 flex-1 px-4 pt-6 pb-10 md:px-8">{children}</main>
    </div>
  );
}
