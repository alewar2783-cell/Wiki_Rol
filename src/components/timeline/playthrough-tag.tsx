import { es } from "@/i18n/es";

/** La etiqueta que distingue un evento de una partida de la historia común. */
export function PlaythroughTag({ name }: { name: string | null }) {
  if (name === null) return null;
  return (
    <span
      title={es.timeline.scope.tag(name)}
      className="border-wiki-border bg-wiki-panel rounded-wiki max-w-full truncate border px-1.5 text-xs"
    >
      {name}
    </span>
  );
}
