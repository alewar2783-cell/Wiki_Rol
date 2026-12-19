import { CrownIcon } from "@/components/icons/crown";
import { LockSimpleIcon } from "@/components/icons/lock-simple";
import type { Metadata } from "next";
import { AppShell } from "@/components/shell/app-shell";
import { es } from "@/i18n/es";

export const metadata: Metadata = { title: `Vista previa — ${es.app.name}` };

const properties: [string, string][] = [
  ["Raza", "Humano"],
  ["Título", "Rey de Varn"],
  ["Facción", "Casa Aldric"],
  ["Ubicación", "Ciudad de Varn"],
];

// Vista previa del diseño de una página de la wiki (DESIGN §1): lienzo + Infobox.
// Todo es estático; en F2 el contenido saldrá del editor de bloques.
export default function DemoPage() {
  return (
    <AppShell worldName={es.shell.sidebarTitle} worldHref="/demo" demo>
      <p className="border-wiki-warning text-wiki-warning rounded-wiki mb-4 border border-dashed px-3 py-1 text-xs">
        {es.demo.badge}
      </p>

      <nav aria-label="Ruta" className="text-wiki-muted mb-1 text-sm">
        Eldoria › Reinos › Aldric III
      </nav>
      <h1 className="font-display text-wiki-accent mb-6 text-3xl font-bold md:text-4xl">
        Aldric III
      </h1>

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_var(--infobox-width)]">
        {/* Infobox: en el móvil va arriba (order-first), en el PC a la derecha y fija */}
        <aside className="border-wiki-border bg-wiki-panel rounded-wiki order-first overflow-hidden border lg:sticky lg:top-20 lg:order-last">
          <h2 className="font-display bg-wiki-header text-wiki-header-fg px-3 py-2 text-center text-lg font-bold">
            Aldric III
          </h2>
          <div className="bg-wiki-header text-wiki-accent flex h-48 items-center justify-center text-6xl">
            <CrownIcon size={56} />
          </div>
          <table className="w-full text-sm">
            <tbody>
              {properties.map(([key, value]) => (
                <tr key={key} className="border-wiki-border border-t">
                  <th className="text-wiki-muted w-2/5 px-3 py-2 text-left font-normal">{key}</th>
                  <td className="px-3 py-2">{value}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </aside>

        <article className="bg-wiki-canvas rounded-wiki max-w-[var(--canvas-max-width)] p-4 md:p-6">
          <p>
            <strong>Aldric III</strong> gobierna la ciudad de Varn desde hace veinte inviernos. Su
            corte es famosa por sus banquetes y temida por sus silencios.
          </p>

          <section className="border-wiki-border bg-wiki-panel rounded-wiki mt-6 overflow-hidden border">
            <h3 className="bg-wiki-header text-wiki-header-fg px-4 py-2 font-bold">Historia</h3>
            <p className="px-4 py-3">
              Subió al trono tras la muerte de su hermano mayor, en circunstancias que nadie en la
              corte se atreve a discutir en voz alta.
            </p>
          </section>

          {/* Así verá el GM un bloque oculto (DESIGN §4). Los jugadores no lo reciben. */}
          <section className="rounded-wiki mt-6 border border-dashed border-[var(--vis-gm)] bg-[repeating-linear-gradient(135deg,transparent_0_10px,rgb(181_82_76/0.06)_10px_20px)]">
            <h3 className="flex items-center gap-2 px-4 py-2 font-bold text-[var(--vis-gm)]">
              <LockSimpleIcon size={16} /> Trasfondo oscuro{" "}
              <span className="text-xs font-normal">(solo GM)</span>
            </h3>
            <p className="px-4 pb-3">Fue él quien envenenó a su hermano.</p>
          </section>
        </article>
      </div>
    </AppShell>
  );
}
