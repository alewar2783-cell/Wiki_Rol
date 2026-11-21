import { UserMinus, UserPlus, Users } from "lucide-react";
import { es } from "@/i18n/es";
import { isNewTokenId } from "@/lib/dungeons/play-view";
import type { PlayerRow } from "@/lib/dungeons/token-view";

// El panel «Jugadores» de «Dirigir», sin estado (se prueba con renderToStaticMarkup): una fila por jugador de la
// partida con el color de su ficha, dónde está («en el plano», «en el piso X» o «sin ficha») y sus botones
// Poner / Quitar, más «Poner a todos» y el interruptor «Revelar al entrar». El nombre es siempre texto.

const t = es.dungeons.play.players;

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
  if (row.place === "here") return t.onPlan;
  return row.place === "other" ? t.onFloor(row.floorName) : t.noToken;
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
  const picked = rows.find((row) => row.participationId === selectedId) ?? null;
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
            const isPicked = row.participationId === selectedId;
            return (
              <li
                key={row.participationId}
                data-token-row={row.participationId}
                data-token-place={row.place}
                className="flex flex-wrap items-center gap-x-2 gap-y-1"
              >
                <button
                  type="button"
                  data-token-pick={row.participationId}
                  aria-pressed={isPicked}
                  aria-label={t.pick(row.name)}
                  onClick={() => onSelect(isPicked ? null : row.participationId)}
                  className={`rounded-wiki flex min-w-0 flex-1 items-center gap-2 border px-2 py-1 text-left ${
                    isPicked
                      ? "border-wiki-accent bg-wiki-canvas font-bold"
                      : "border-wiki-border bg-wiki-panel hover:bg-wiki-canvas"
                  }`}
                >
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
                </button>
                {row.place !== "here" && (
                  <button
                    type="button"
                    data-token-put={row.participationId}
                    aria-label={t.putAria(row.name)}
                    disabled={busy}
                    onClick={() => onPut(row.participationId)}
                    className={button}
                  >
                    <UserPlus size={14} aria-hidden /> {t.put}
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
                    <UserMinus size={14} aria-hidden /> {t.remove}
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
          <Users size={14} aria-hidden /> {t.putAll}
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
          {es.dungeons.play.revealOnEnter}
        </span>
        <span className="text-wiki-muted text-xs">{t.revealHint}</span>
      </label>
    </section>
  );
}
