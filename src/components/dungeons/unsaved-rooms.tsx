import { esDungeons } from "@/i18n/dungeons";
import type { Room } from "@/lib/dungeons/types";

// El aviso de las salas cuyo texto no se pudo guardar. Se ve en cualquier modo y sala: lo escrito sigue en la pantalla
// hasta que se reintente.

const t = esDungeons.roomForm;

export function UnsavedRoomsView({
  rooms,
  saving,
  onRetry,
}: {
  rooms: { room: Room; error: string }[];
  saving: boolean;
  onRetry: () => void;
}) {
  const first = rooms[0];
  if (!first) return null;
  const names = rooms.map(({ room }) => `«${room.name || esDungeons.defaultRoomName}»`).join(", ");
  return (
    <div
      role="alert"
      data-unsaved-rooms=""
      className="border-wiki-danger rounded-wiki flex flex-col gap-2 border p-3 text-sm"
    >
      <p className="text-wiki-danger font-bold break-words">{t.unsaved(names)}</p>
      <p>
        {first.error} {t.unsavedHelp}
      </p>
      <button
        type="button"
        data-unsaved-retry=""
        disabled={saving}
        onClick={onRetry}
        className="border-wiki-border bg-wiki-bg hover:bg-wiki-canvas rounded-wiki self-start border px-3 py-1 disabled:opacity-40"
      >
        {t.retry}
      </button>
    </div>
  );
}
