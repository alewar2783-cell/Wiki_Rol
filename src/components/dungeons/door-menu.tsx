import { TrashIcon } from "@/components/icons/trash";
import { XIcon } from "@/components/icons/x";
import { esDungeons } from "@/i18n/dungeons";
import { DOOR_KINDS, type DoorKind } from "@/lib/dungeons/types";

// El menú de una puerta elegida con la herramienta Puerta, sin estado (se prueba con renderToStaticMarkup):
// cambiar su tipo o borrarla. Vive en el panel de al lado, así se llega con el teclado.

const t = esDungeons.doorMenu;

type Props = {
  kind: DoorKind;
  pending: boolean;
  onKind: (kind: DoorKind) => void;
  onDelete: () => void;
  onClose: () => void;
};

export function DoorMenu({ kind, pending, onKind, onDelete, onClose }: Props) {
  return (
    <section
      data-door-menu=""
      aria-label={t.title}
      className="border-wiki-accent rounded-wiki flex flex-col gap-3 border p-3"
    >
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-lg font-bold">{t.title}</h2>
        <button type="button" aria-label={t.close} onClick={onClose}>
          <XIcon size={16} aria-hidden />
        </button>
      </div>
      <div role="group" aria-label={t.kind} className="flex flex-wrap gap-1">
        {DOOR_KINDS.map((one) => (
          <button
            key={one}
            type="button"
            data-door-kind={one}
            aria-pressed={kind === one}
            disabled={pending}
            onClick={() => onKind(one)}
            className={`rounded-wiki border px-2 py-1 text-sm disabled:opacity-60 ${
              kind === one
                ? "border-wiki-accent bg-wiki-canvas font-bold"
                : "border-wiki-border bg-wiki-panel hover:bg-wiki-canvas"
            }`}
          >
            {esDungeons.doorKinds[one]}
          </button>
        ))}
      </div>
      <button
        type="button"
        data-door-delete=""
        disabled={pending}
        onClick={onDelete}
        className="border-wiki-danger text-wiki-danger rounded-wiki inline-flex items-center gap-1 self-start border px-3 py-1 text-sm disabled:opacity-60"
      >
        <TrashIcon size={14} aria-hidden /> {t.delete}
      </button>
    </section>
  );
}
