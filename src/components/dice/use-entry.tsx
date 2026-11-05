import { es } from "@/i18n/es";
import type { RollEntry } from "@/lib/dice/log";

/** El aviso de que alguien usó una habilidad: una línea de texto, tachada si se deshizo. */
export function UseEntry({ entry }: { entry: RollEntry }) {
  const time = new Date(entry.createdAt).toLocaleTimeString("es", {
    hour: "2-digit",
    minute: "2-digit",
  });
  const text = entry.message ?? "";
  return (
    <li className="border-wiki-border bg-wiki-panel rounded-wiki flex items-baseline gap-2 border px-3 py-2 text-sm">
      <span className="min-w-0 break-words">{entry.undoneAt ? <s>{text}</s> : text}</span>
      {entry.undoneAt && <span className="text-wiki-muted text-xs">{es.abilities.undone}</span>}
      {entry.visibility !== "all" && (
        <span className="text-[var(--vis-gm)] text-xs">{es.dice.privateBadge}</span>
      )}
      <span className="text-wiki-muted ml-auto text-xs">{time}</span>
    </li>
  );
}
