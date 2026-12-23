import { CornersInIcon } from "@/components/icons/corners-in";
import { CornersOutIcon } from "@/components/icons/corners-out";
import { esDungeons } from "@/i18n/dungeons";

// El botón de pantalla completa. Puro: quien lo usa le pasa lo que dice `useFullscreen`. Si el navegador no soporta
// la pantalla completa, no se dibuja.
export function FullscreenButtonView({
  supported,
  active,
  onToggle,
}: {
  supported: boolean;
  active: boolean;
  onToggle: () => void;
}) {
  if (!supported) return null;
  const Icon = active ? CornersInIcon : CornersOutIcon;
  const label = active ? esDungeons.player.exitFullscreen : esDungeons.player.fullscreen;
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-pressed={active}
      className="border-wiki-border bg-wiki-panel rounded-wiki hover:border-wiki-accent inline-flex items-center gap-2 border px-3 py-1 text-sm"
    >
      <Icon size={16} aria-hidden /> {label}
    </button>
  );
}
