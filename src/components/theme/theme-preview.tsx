import { CastleTurretIcon } from "@/components/icons/castle-turret";
import { es } from "@/i18n/es";
import { colorSchemeOf, themeStyleVars } from "@/lib/theme/css";
import type { Theme } from "@/lib/theme/schema";

// La vista previa en vivo: una página de ejemplo con las variables del borrador aplicadas SOLO a este contenedor (así no
// se toca el resto de la pantalla). Usa los mismos tokens que la app real: lo que se ve acá es lo que verán los jugadores.
export function ThemePreview({ theme, worldSlug }: { theme: Theme; worldSlug: string }) {
  const t = es.theme.preview;
  const vars = themeStyleVars(theme, worldSlug);
  return (
    <div
      data-theme-preview
      data-theme-scope
      aria-label={t.title}
      role="group"
      className="rounded-wiki overflow-hidden border p-4"
      style={{
        ...vars,
        colorScheme: colorSchemeOf(theme.colors),
        backgroundColor: "var(--wiki-bg)",
        backgroundImage:
          "linear-gradient(color-mix(in srgb, var(--wiki-bg) var(--wiki-bg-veil), transparent), color-mix(in srgb, var(--wiki-bg) var(--wiki-bg-veil), transparent)), var(--wiki-bg-image)",
        backgroundSize: "auto, var(--wiki-bg-size)",
        backgroundRepeat: "no-repeat, var(--wiki-bg-repeat)",
        backgroundPosition: "center",
        borderColor: "var(--wiki-panel-border)",
        color: "var(--wiki-text)",
        fontFamily: "var(--wiki-font-body)",
      }}
    >
      <div className="bg-wiki-canvas rounded-wiki wiki-surface border-wiki-border flex flex-col gap-3 border p-4">
        <h3 className="font-display text-wiki-title text-2xl font-bold">{t.page}</h3>
        <p className="wiki-read">
          {t.body}{" "}
          <span className="mention">
            <CastleTurretIcon size={14} className="inline align-[-0.15em]" /> {t.mention}
          </span>
          .
        </p>

        <section className="bg-wiki-panel border-wiki-border rounded-wiki wiki-surface overflow-hidden border">
          <header className="bg-wiki-header text-wiki-header-fg font-display px-3 py-1 font-bold">
            {t.panel}
          </header>
          <p className="text-wiki-muted p-3 text-sm">{t.body}…</p>
        </section>

        <table className="border-wiki-border rounded-wiki wiki-surface w-full border text-sm">
          <caption className="bg-wiki-header text-wiki-header-fg font-display px-3 py-1 text-left font-bold">
            {t.infobox}
          </caption>
          <tbody className="bg-wiki-panel">
            <tr>
              <th className="border-wiki-border w-2/5 border-t px-3 py-1 text-left">{t.row}</th>
              <td className="border-wiki-border border-t px-3 py-1">{t.value}</td>
            </tr>
            <tr>
              <th className="border-wiki-border w-2/5 border-t px-3 py-1 text-left">{t.row}</th>
              <td className="text-wiki-muted border-wiki-border border-t px-3 py-1">{t.value}</td>
            </tr>
          </tbody>
        </table>

        <p
          className="rounded-wiki px-3 py-2 text-sm"
          style={{
            borderLeft: "4px solid var(--wiki-warning)",
            background: "var(--wiki-panel-bg)",
          }}
        >
          {t.callout}
        </p>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            tabIndex={-1}
            className="bg-wiki-accent text-wiki-bg rounded-wiki px-3 py-1 text-sm font-semibold"
          >
            {t.dice}
          </button>
          <span className="text-wiki-success text-sm">●</span>
          <span className="text-wiki-warning text-sm">●</span>
          <span className="text-wiki-danger text-sm">●</span>
          <span className="text-wiki-link text-sm underline">{t.mention}</span>
        </div>
      </div>
    </div>
  );
}
