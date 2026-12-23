import { DiceFiveIcon } from "@/components/icons/dice-five";
import { esDungeons } from "@/i18n/dungeons";

const t = esDungeons.roomForm;

// El botón «Generar contenido» de la ficha de una sala en modo edición (vista pura). Queda desactivado mientras
// la acción trabaja; la confirmación y la llamada las hace la ficha.
export function RoomGenerateButtonView({
  pending,
  onClick,
}: {
  pending: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      data-room-generate=""
      disabled={pending}
      onClick={onClick}
      className="border-wiki-border bg-wiki-bg hover:bg-wiki-canvas rounded-wiki inline-flex items-center gap-1 self-start border px-2 py-1 text-sm disabled:opacity-40"
    >
      <DiceFiveIcon size={14} aria-hidden /> {pending ? t.generating : t.generate}
    </button>
  );
}
