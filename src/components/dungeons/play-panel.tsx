import { EyeIcon } from "@/components/icons/eye";
import { EyeSlashIcon } from "@/components/icons/eye-slash";
import { UserMinusIcon } from "@/components/icons/user-minus";
import { esDungeons } from "@/i18n/dungeons";
import { type PartyPlace, type PlayCounts } from "@/lib/dungeons/play-view";

// El panel lateral del modo «Dirigir», sin estado (se prueba con renderToStaticMarkup): la partida, los
// contadores del piso, dónde está el grupo y, si se puede cambiar, el interruptor «Revelar al entrar» y los
// botones del piso. Los textos del GM (nombre de la sala) salen siempre como texto.

const t = esDungeons.play;

const button =
  "border-wiki-border bg-wiki-bg hover:bg-wiki-canvas rounded-wiki inline-flex items-center gap-1 border px-2 py-1 text-sm disabled:opacity-40";

type Props = {
  /** La partida en curso; `null` si no hay (entonces solo se avisa). */
  playthroughName: string | null;
  counts: PlayCounts;
  place: PartyPlace;
  /** Pantalla grande: se pueden cambiar cosas. Si no, solo se ve el estado. */
  canChange: boolean;
  revealOnEnter: boolean;
  /**
   * Muestra el interruptor «Revelar al entrar» (que es uno solo para el grupo y las fichas): acá solo con la
   * herramienta Grupo; con la herramienta Jugadores lo muestra el panel de jugadores.
   */
  revealToggle: boolean;
  /** Hay un cambio de salas o de piso en vuelo (los botones del piso esperan). */
  floorBusy: boolean;
  /** Lo mismo para «Ocultar piso», que además espera a las puertas en vuelo (las borra). */
  hideBusy: boolean;
  /** Hay un cambio del grupo en vuelo. */
  partyBusy: boolean;
  /** La última lectura del estado falló: lo que se ve puede estar desactualizado. */
  readFailed: boolean;
  onRevealOnEnter: (value: boolean) => void;
  onRevealFloor: () => void;
  onHideFloor: () => void;
  onRemoveParty: () => void;
};

export function PlayPanelView({
  playthroughName,
  counts,
  place,
  canChange,
  revealOnEnter,
  revealToggle,
  floorBusy,
  hideBusy,
  partyBusy,
  readFailed,
  onRevealOnEnter,
  onRevealFloor,
  onHideFloor,
  onRemoveParty,
}: Props) {
  if (playthroughName === null) {
    return (
      <section data-direct-notice="" role="status" className="flex flex-col gap-1 text-sm">
        <p className="font-bold">{t.noPlaythrough}</p>
        <p className="text-wiki-muted text-xs">{t.noPlaythroughHelp}</p>
      </section>
    );
  }
  const partyText =
    place.kind === "here"
      ? t.partyIn(place.room.name || esDungeons.defaultRoomName)
      : place.kind === "elsewhere"
        ? t.partyElsewhere
        : t.partyNowhere;
  return (
    <section data-direct-panel="" className="flex flex-col gap-3 text-sm">
      <div className="flex flex-col gap-1">
        <h2 className="text-lg font-bold">{t.panelTitle}</h2>
        <p className="text-wiki-muted text-xs">{t.playthrough(playthroughName)}</p>
      </div>
      {readFailed && (
        <p role="status" className="text-wiki-warning text-xs">
          {t.errors.readFailed}
        </p>
      )}
      <div className="flex flex-col gap-1">
        <p data-direct-counts="" className="font-bold">
          {t.counts(counts.revealed, counts.rooms, counts.resolved, counts.pins)}
        </p>
        <p className="text-wiki-muted text-xs">{t.countsScope}</p>
      </div>
      <div className="flex flex-col gap-2">
        <h3 className="font-bold">{t.partyTitle}</h3>
        <p data-direct-party-place="">{partyText}</p>
        {canChange && (
          <>
            {revealToggle && (
              <label className="flex flex-col gap-1">
                <span className="flex items-center gap-2">
                  <input
                    data-reveal-on-enter=""
                    type="checkbox"
                    checked={revealOnEnter}
                    disabled={partyBusy}
                    onChange={(event) => onRevealOnEnter(event.target.checked)}
                  />
                  {t.revealOnEnter}
                </span>
                <span className="text-wiki-muted text-xs">{t.revealOnEnterHint}</span>
              </label>
            )}
            <button
              type="button"
              data-direct-remove-party=""
              disabled={partyBusy || place.kind !== "here"}
              onClick={onRemoveParty}
              className={`${button} self-start`}
            >
              <UserMinusIcon size={14} aria-hidden /> {t.partyRemove}
            </button>
          </>
        )}
      </div>
      {canChange ? (
        <div className="flex flex-col gap-2">
          <h3 className="font-bold">{t.floorTitle}</h3>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              data-direct-reveal-floor=""
              disabled={floorBusy}
              onClick={onRevealFloor}
              className={button}
            >
              <EyeIcon size={14} aria-hidden /> {t.revealFloor}
            </button>
            <button
              type="button"
              data-direct-hide-floor=""
              disabled={hideBusy}
              onClick={onHideFloor}
              className={button}
            >
              <EyeSlashIcon size={14} aria-hidden /> {t.hideFloor}
            </button>
          </div>
          <p className="text-wiki-muted text-xs">{t.floorNote}</p>
        </div>
      ) : (
        <p className="text-wiki-muted text-xs">{t.desktopOnly}</p>
      )}
    </section>
  );
}
