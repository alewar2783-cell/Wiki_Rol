import { EyeIcon } from "@/components/icons/eye";
import { esDungeons } from "@/i18n/dungeons";

// «Revelar tocando salas»: el atajo de un toque por sala. Va plegado al final del panel y pide confirmación al
// activarlo, porque con él un toque de más muestra una sala a los jugadores.

const t = esDungeons.play.tapReveal;

export function TapRevealView({ active, onToggle }: { active: boolean; onToggle: () => void }) {
  return (
    <details data-tap-reveal="" className="border-wiki-border border-t pt-3 text-sm">
      <summary className="text-wiki-muted cursor-pointer text-xs">{t.title}</summary>
      <div className="mt-2 flex flex-col gap-2">
        <p className="text-wiki-muted text-xs">{t.help}</p>
        <button
          type="button"
          data-direct-tool="reveal"
          aria-pressed={active}
          onClick={onToggle}
          className={`rounded-wiki inline-flex items-center gap-1 self-start border px-2 py-1 text-sm ${
            active
              ? "border-wiki-accent bg-wiki-canvas font-bold"
              : "border-wiki-border bg-wiki-bg hover:bg-wiki-canvas"
          }`}
        >
          <EyeIcon size={14} aria-hidden /> {active ? t.stop : t.start}
        </button>
      </div>
    </details>
  );
}
