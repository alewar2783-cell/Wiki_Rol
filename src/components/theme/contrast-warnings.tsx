import { es } from "@/i18n/es";
import { checkContrast } from "@/lib/theme/contrast";
import type { ThemeColors } from "@/lib/theme/schema";

// El validador de contraste (THEME-07, WCAG AA): avisa cuando un texto o un color no se lee bien sobre su fondo.
// No bloquea nada: el GM decide.
export function ContrastWarnings({ colors }: { colors: ThemeColors }) {
  const t = es.theme.contrast;
  const issues = checkContrast(colors);
  return (
    <section aria-label={t.title} className="flex flex-col gap-1">
      <h4 className="text-wiki-muted text-xs font-semibold tracking-wide uppercase">{t.title}</h4>
      {issues.length === 0 ? (
        <p role="status" className="text-wiki-success text-sm">
          {t.ok}
        </p>
      ) : (
        <ul role="status" className="text-wiki-warning flex flex-col gap-0.5 text-sm">
          {issues.map((issue) => (
            <li key={issue.id}>
              {t.issue(
                es.theme.colors[issue.foreground],
                es.theme.colors[issue.background],
                issue.ratio,
                issue.required,
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
