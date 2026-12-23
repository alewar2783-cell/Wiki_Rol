import { UserMinusIcon } from "@/components/icons/user-minus";
import { UserPlusIcon } from "@/components/icons/user-plus";
import { UsersThreeIcon } from "@/components/icons/users-three";
import { esDungeons } from "@/i18n/dungeons";
import { isNewTokenId } from "@/lib/dungeons/play-view";
import type { PlayerRow } from "@/lib/dungeons/token-view";

// El panel «Jugadores» de «Dirigir», sin estado (se prueba con renderToStaticMarkup): una fila por jugador de la
// partida con el color de su ficha, dónde está («en el plano», «en el piso X» o «sin ficha») y sus botones
// Poner / Quitar, más «Poner a todos» y el interruptor «Revelar al entrar». El nombre es siempre texto.

const t = esDungeons.play.players;

const button =
  "border-wiki-border bg-wiki-bg hover:bg-wiki-canvas rounded-wiki inline-flex items-center gap-1 border px-2 py-1 text-sm disabled:opacity-40";

export type TokenPanelProps = {
  rows: PlayerRow[];
  /** No se pudo leer la lista de jugadores de la partida. */
  rosterFailed: boolean;
  /** El jugador elegido para tocar una casilla del plano (su participación), o `null`. */
  selectedId: string | null;
  revealOnEnter: boolean;
  /** Hay un cambio de fichas en vuelo (los botones que crean esperan). */
  busy: boolean;
  onSelect: (participationId: string | null) => void;
  onPut: (participationId: string) => void;
  onRemove: (tokenId: string) => void;
  onPutAll: () => void;
  onRevealOnEnter: (value: boolean) => void;
};

function placeText(row: PlayerRow): string {
  switch (row.place) {
    case "here":
      return t.onPlan;
    case "other":
      return t.onFloor(row.floorName);
    case "inactive":
      return t.inactiveToken;
    case "loose":
      return t.looseToken;
    default:
      return t.noToken;
  }
}

/** El color, el nombre (siempre texto) y dónde está la ficha: es el nombre accesible del botón de la fila. */
function RowLabel({ row }: { row: PlayerRow }) {
  return (
    <>
      <span
        aria-hidden
        style={{
          background: row.color,
          display: "inline-block",
          width: 12,
          height: 12,
          borderRadius: "50%",
          flexShrink: 0,
        }}
      />
      <span className="min-w-0 flex-1 break-words">
        {row.name}
        <span data-token-state="" className="text-wiki-muted block text-xs font-normal">
          {placeText(row)}
        </span>
      </span>
    </>
  );
}

export function TokenPanelView({
  rows,
  rosterFailed,
  selectedId,
  revealOnEnter,
  busy,
  onSelect,
  onPut,
  onRemove,
  onPutAll,
  onRevealOnEnter,
}: TokenPanelProps) {
  const picked =
    selectedId === null ? null : (rows.find((row) => row.participationId === selectedId) ?? null);
  const missing = rows.some((row) => row.token === null);
  return (
    <section data-token-panel="" className="flex flex-col gap-3 text-sm">
      <h3 className="font-bold">{t.title}</h3>
      {rosterFailed ? (
        <p data-token-roster-failed="" role="status" className="text-wiki-warning text-xs">
          {t.readFailed}
        </p>
      ) : rows.length === 0 ? (
        <p data-token-empty="" className="text-wiki-muted text-xs">
          {t.empty}
        </p>
      ) : (
        <ul aria-label={t.listLabel} className="flex flex-col gap-2">
          {rows.map((row) => {
            const id = row.participationId;
            // Una ficha de un jugador inactivo o suelta no se elige: solo se quita
            const choosable = id !== null && row.place !== "inactive";
            const isPicked = choosable && id === selectedId;
            return (
              <li
                key={row.token?.id ?? id}
                data-token-row={id ?? row.token?.id}
                data-token-place={row.place}
                className="flex flex-wrap items-center gap-x-2 gap-y-1"
              >
                {choosable ? (
                  <button
                    type="button"
                    data-token-pick={id}
                    aria-pressed={isPicked}
                    onClick={() => onSelect(isPicked ? null : id)}
                    className={`rounded-wiki flex min-w-0 flex-1 items-center gap-2 border px-2 py-1 text-left ${
                      isPicked
                        ? "border-wiki-accent bg-wiki-canvas font-bold"
                        : "border-wiki-border bg-wiki-panel hover:bg-wiki-canvas"
                    }`}
                  >
                    <RowLabel row={row} />
                  </button>
                ) : (
                  <div className="flex min-w-0 flex-1 items-center gap-2 px-2 py-1">
                    <RowLabel row={row} />
                  </div>
                )}
                {id !== null && (row.place === "none" || row.place === "other") && (
                  <button
                    type="button"
                    data-token-put={id}
                    aria-label={row.place === "other" ? t.bringAria(row.name) : t.putAria(row.name)}
                    disabled={busy}
                    onClick={() => onPut(id)}
                    className={button}
                  >
                    <UserPlusIcon size={14} aria-hidden /> {row.place === "other" ? t.bring : t.put}
                  </button>
                )}
                {row.token && (
                  <button
                    type="button"
                    data-token-remove={row.token.id}
                    aria-label={t.removeAria(row.name)}
                    disabled={isNewTokenId(row.token.id)}
                    onClick={() => row.token && onRemove(row.token.id)}
                    className={button}
                  >
                    <UserMinusIcon size={14} aria-hidden /> {t.remove}
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {picked && (
        <p data-token-picked="" className="text-wiki-muted text-xs">
          {t.picked(picked.name)}
        </p>
      )}
      <div className="flex flex-col gap-1">
        <button
          type="button"
          data-token-put-all=""
          disabled={busy || !missing}
          onClick={onPutAll}
          className={`${button} self-start`}
        >
          <UsersThreeIcon size={14} aria-hidden /> {t.putAll}
        </button>
        <p className="text-wiki-muted text-xs">{t.putAllHint}</p>
      </div>
      <label className="flex flex-col gap-1">
        <span className="flex items-center gap-2">
          <input
            data-tokens-reveal-on-enter=""
            type="checkbox"
            checked={revealOnEnter}
            onChange={(event) => onRevealOnEnter(event.target.checked)}
          />
          {esDungeons.play.revealOnEnter}
        </span>
        <span className="text-wiki-muted text-xs">{t.revealHint}</span>
      </label>
    </section>
  );
}
