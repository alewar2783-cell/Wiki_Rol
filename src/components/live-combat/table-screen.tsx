"use client";

import { useEffect, useRef } from "react";
import { XIcon } from "@/components/icons/x";
import { esLiveCombat } from "@/i18n/live-combat";
import { lower } from "@/lib/live-combat/fight";
import type { TableRow, TableView } from "@/lib/live-combat/player-view";
import { PublicNotes } from "./notes";
import { Avatar, Bar } from "./parts";

const { table: t, player, words } = esLiveCombat;

/**
 * La Vista de jugador: el GM apoya la tablet en la mesa y todos miran. Tapa la pantalla entera, también el menú de la wiki,
 * y dibuja solo lo que trae `tableView`. Se sale únicamente con su botón.
 */
export function TableScreen({ view, onExit }: { view: TableView; onExit: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const node = dialog.current;
    if (!node) return;
    // Llega abierto desde el servidor, para que al recargar no se vea ni un instante lo del GM; acá pasa a tapar todo
    node.close();
    node.showModal();
    // Que un Enter sin querer no toque «Salir»
    node.focus();
    return () => node.close();
  }, []);
  return (
    <dialog
      ref={dialog}
      open
      tabIndex={-1}
      aria-label={t.title}
      onCancel={(event) => event.preventDefault()}
      onClose={() => {
        // Escape dos veces la cierra igual en algunos navegadores: vuelve a abrirse
        if (dialog.current && !dialog.current.open) dialog.current.showModal();
      }}
      className="bg-wiki-canvas text-wiki-text fixed inset-0 z-[70] m-0 h-dvh max-h-none w-screen max-w-none overflow-y-auto border-0 p-4 outline-none md:p-6"
    >
      <div className="mx-auto flex min-h-full max-w-5xl flex-col gap-4">
        {view.state === "fight" ? (
          <>
            <div
              role="status"
              className="border-wiki-glass-line bg-wiki-glass rounded-wiki-panel border px-5 py-4"
            >
              <small className="text-wiki-muted font-bold">{player.round(view.round)}</small>
              <p className="text-4xl leading-tight font-bold wrap-anywhere md:text-5xl">
                {player.turnOf(view.turn.name)}
              </p>
              {view.next && <p className="text-wiki-soft mt-1 text-lg">{player.then(view.next)}</p>}
            </div>
            <ul aria-label={player.inFight} className="grid gap-2 sm:grid-cols-2">
              {view.list.map((row) => (
                <Row key={row.key} row={row} />
              ))}
            </ul>
            <PublicNotes notes={view.notes} className="text-lg" />
          </>
        ) : view.state === "end" ? (
          <>
            <h2 className="text-4xl font-bold">{player.ended}</h2>
            <ul className="flex flex-col gap-2 text-lg">
              {view.enemies.map((one, index) => (
                <li key={index} className="wiki-glass flex justify-between gap-3 px-4 py-3">
                  <b>{one.name}</b>
                  {one.word}
                </li>
              ))}
            </ul>
            <PublicNotes notes={view.notes} className="text-lg" />
          </>
        ) : (
          <p className="py-20 text-center text-2xl font-bold">{player.none}</p>
        )}
        <button
          type="button"
          onClick={onExit}
          className="btn btn-quiet text-wiki-muted mx-auto mt-auto min-h-11"
        >
          <XIcon size={16} />
          {t.exit}
        </button>
      </div>
    </dialog>
  );
}

function Row({ row }: { row: TableRow }) {
  return (
    <li
      aria-current={row.turn ? "true" : undefined}
      className={`rounded-wiki-panel bg-wiki-glass flex min-h-19 items-center gap-3 border px-4 py-3 ${row.turn ? "border-2 border-(--wiki-focus)" : "border-wiki-glass-line"} ${row.out ? "opacity-55" : ""}`}
    >
      <Avatar of={row} size="lg" />
      <div className="min-w-0 flex-1">
        <b className="block text-xl leading-tight wrap-anywhere">{row.name}</b>
        {row.hp && (
          <span className="mt-1.5 flex items-center gap-2.5 text-lg">
            <Bar now={row.hp.now} max={row.hp.max} />
            <span className="shrink-0 tabular-nums">
              <b>{row.hp.now}</b> / {row.hp.max}
            </span>
          </span>
        )}
        {/* Con los números a la vista, la palabra solo agrega algo si ya no pelea */}
        {((row.word && !row.hp) || row.out) && (
          <span className="text-wiki-soft block">{row.word ?? words.out}</span>
        )}
        {row.effects.length > 0 && (
          <span className="text-wiki-muted block">{row.effects.map(lower).join(", ")}</span>
        )}
      </div>
    </li>
  );
}
