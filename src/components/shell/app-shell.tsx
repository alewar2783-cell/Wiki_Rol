import type { ReactNode } from "react";
import { MobileNav } from "./mobile-nav";
import { Sidebar } from "./sidebar";
import { Topbar } from "./topbar";

type AppShellProps = {
  children: ReactNode;
  /** Si se indica, estamos dentro de un mundo: se muestran el árbol y la navegación de sesión. */
  worldName?: string;
};

// Estructura general de la app (DESIGN §1):
// barra superior · panel lateral (escritorio) · contenido · navegación inferior (móvil).
export function AppShell({ children, worldName }: AppShellProps) {
  const insideWorld = worldName !== undefined;

  return (
    <div className="flex min-h-screen flex-col">
      <Topbar worldName={worldName} />
      <div className="flex flex-1">
        {insideWorld && <Sidebar />}
        {/* pb-24 en móvil: deja sitio para la navegación inferior */}
        <main
          className={`min-w-0 flex-1 px-4 pt-6 md:px-8 md:pb-10 ${insideWorld ? "pb-24" : "pb-10"}`}
        >
          {children}
        </main>
      </div>
      {insideWorld && <MobileNav />}
    </div>
  );
}
