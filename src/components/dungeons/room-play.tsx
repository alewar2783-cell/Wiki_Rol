import type { ReactNode } from "react";
import { CheckIcon } from "@/components/icons/check";
import { DoorOpenIcon } from "@/components/icons/door-open";
import { EyeIcon } from "@/components/icons/eye";
import { EyeSlashIcon } from "@/components/icons/eye-slash";
import { UsersThreeIcon } from "@/components/icons/users-three";
import { esDungeons } from "@/i18n/dungeons";
import type { PlayState } from "@/lib/dungeons/play-types";
import { doorLook, pinShown, type RoomDoor } from "@/lib/dungeons/play-view";
import type { Pin, Room } from "@/lib/dungeons/types";

// Dirigir desde la ficha de una sala, sin estado (se prueba con renderToStaticMarkup): mostrarla u ocultarla, traer al
// grupo, sus puertas y sus pines. Son botones y no toques sobre el plano: es lo que se usa desde el celular, y por eso
// miden 44 px de alto.

const t = esDungeons.play;

const button =
  "border-wiki-border bg-wiki-bg hover:bg-wiki-canvas rounded-wiki inline-flex min-h-11 items-center gap-2 border px-3 py-1 text-left text-sm disabled:opacity-40";

type Props = {
  room: Room;
  doors: RoomDoor[];
  pins: Pin[];
  state: PlayState;
  revealOnEnter: boolean;
  /** Hay un cambio de salas, del piso o del grupo en vuelo. */
  busy: boolean;
  onToggleRoom: () => void;
  onBringParty: () => void;
  onRevealOnEnter: (value: boolean) => void;
  onDoor: (doorId: string) => void;
  onPin: (pinId: string) => void;
  onRevealPin: (pinId: string, revealed: boolean) => void;
};

export function RoomPlayView({
  room,
  doors,
  pins,
  state,
  revealOnEnter,
  busy,
  onToggleRoom,
  onBringParty,
  onRevealOnEnter,
  onDoor,
  onPin,
  onRevealPin,
}: Props) {
  const revealed = state.rooms[room.id]?.revealed === true;
  const partyHere = state.party?.roomId === room.id;
  const name = room.name || esDungeons.defaultRoomName;
  return (
    <section
      data-room-play={room.id}
      aria-label={t.room.label(name)}
      className="flex flex-col gap-3"
    >
      <p className="text-sm">
        <strong className="break-words">{name}</strong>{" "}
        <span className="text-wiki-muted">{revealed ? t.room.nowRevealed : t.room.nowHidden}</span>
      </p>
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          data-room-play-reveal=""
          disabled={busy}
          onClick={onToggleRoom}
          className={button}
        >
          {revealed ? <EyeSlashIcon size={16} aria-hidden /> : <EyeIcon size={16} aria-hidden />}
          {revealed ? t.room.hide : t.room.reveal}
        </button>
        <button
          type="button"
          data-room-play-party=""
          disabled={busy || partyHere}
          onClick={onBringParty}
          className={button}
        >
          <UsersThreeIcon size={16} aria-hidden /> {partyHere ? t.room.partyHere : t.room.bring}
        </button>
      </div>
      <label className="flex min-h-11 items-center gap-2 text-sm">
        <input
          data-room-play-reveal-on-enter=""
          type="checkbox"
          checked={revealOnEnter}
          disabled={busy}
          onChange={(event) => onRevealOnEnter(event.target.checked)}
        />
        {t.room.revealOnBring}
      </label>
      {doors.length > 0 && (
        <Group title={t.room.doors}>
          {doors.map(({ door, to, room: next }) => {
            const look = doorLook(door.kind, state.doors[door.id]);
            const place = t.room.doorTo[to];
            return (
              <button
                key={door.id}
                type="button"
                data-room-play-door={door.id}
                disabled={busy}
                onClick={() => onDoor(door.id)}
                className={button}
              >
                <DoorOpenIcon size={16} aria-hidden className="shrink-0" />
                <span className="min-w-0 break-words">
                  {t.room.doorActions[door.kind === "secret" && look === "open" ? "conceal" : look]}{" "}
                  {t.room.doorName(place, next ? next.name || esDungeons.defaultRoomName : null)}
                  <span className="text-wiki-muted"> · {t.doorLooks[look]}</span>
                </span>
              </button>
            );
          })}
        </Group>
      )}
      {pins.length > 0 && (
        <Group title={t.room.pins}>
          {pins.map((pin) => {
            const resolved = state.pins[pin.id]?.resolved === true;
            const shown = pinShown(pin, state.pins[pin.id]);
            const pinName = pin.label || pin.beast?.name || esDungeons.pinKinds[pin.kind];
            const revealLabel = shown ? t.room.hidePin(pinName) : t.room.revealPin(pinName);
            return (
              <div key={pin.id} className="flex gap-2">
                <button
                  type="button"
                  data-room-play-pin={pin.id}
                  aria-pressed={resolved}
                  onClick={() => onPin(pin.id)}
                  className={`${button} min-w-0 flex-1`}
                >
                  <CheckIcon
                    size={16}
                    aria-hidden
                    className={`shrink-0 ${resolved ? "" : "opacity-20"}`}
                  />
                  <span className="min-w-0 break-words">
                    {pinName}
                    {resolved && <span className="text-wiki-muted"> · {t.resolved}</span>}
                    <span className="text-wiki-muted">
                      {" "}
                      · {shown ? t.room.pinShown : t.room.pinHidden}
                    </span>
                  </span>
                </button>
                <button
                  type="button"
                  data-room-play-pin-reveal={pin.id}
                  aria-label={revealLabel}
                  title={revealLabel}
                  onClick={() => onRevealPin(pin.id, !shown)}
                  className={`${button} min-w-11 shrink-0 justify-center`}
                >
                  {shown ? (
                    <EyeSlashIcon size={16} aria-hidden />
                  ) : (
                    <EyeIcon size={16} aria-hidden />
                  )}
                </button>
              </div>
            );
          })}
          <p className="text-wiki-muted text-xs">{t.room.pinsHint}</p>
        </Group>
      )}
    </section>
  );
}

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-2">
      <h3 className="text-wiki-muted text-xs font-bold tracking-wide uppercase">{title}</h3>
      {children}
    </div>
  );
}
