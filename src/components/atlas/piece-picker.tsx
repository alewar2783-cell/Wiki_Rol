"use client";

import { useState } from "react";
import { es } from "@/i18n/es";
import { imageOf, kindOf, PIECE_KINDS, PIECE_NAMES, type PieceName } from "@/lib/atlas/pieces";
import { plain } from "@/lib/atlas/search";

const text = es.maps.atlas.edit;

/** La lista de dibujos, por grupo o por nombre. */
export function PiecePicker({
  piece,
  loose = false,
  onPick,
}: {
  piece: PieceName | null;
  /** Sin los lugares: el pincel solo pinta paisaje. */
  loose?: boolean;
  onPick: (piece: PieceName) => void;
}) {
  const kinds = PIECE_KINDS.filter((kind) => !loose || kind !== "lugares");
  const [kind, setKind] = useState(piece ? kindOf(piece) : kinds[0]!);
  const [query, setQuery] = useState("");
  const wanted = plain(query);
  const found = PIECE_NAMES.filter(
    (name) =>
      kinds.includes(kindOf(name)) &&
      (wanted ? plain(text.pieces[name]).includes(wanted) : kindOf(name) === kind),
  );
  return (
    <div className="flex min-h-0 flex-col gap-2">
      <input
        type="search"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        placeholder={text.searchPiece}
        aria-label={text.searchPiece}
        className="border-wiki-border bg-wiki-bg rounded-wiki placeholder:text-wiki-muted border px-2 py-1"
      />
      <div role="group" aria-label={text.pieceKind} className="flex flex-wrap gap-1">
        {kinds.map((one) => (
          <button
            key={one}
            type="button"
            aria-pressed={!wanted && one === kind}
            onClick={() => {
              setKind(one);
              setQuery("");
            }}
            className={`btn btn-sm ${!wanted && one === kind ? "btn-primary" : "btn-quiet"}`}
          >
            {text.pieceKinds[one]}
          </button>
        ))}
      </div>
      {found.length === 0 && <p className="text-wiki-muted">{text.noPieces}</p>}
      <div className="grid max-h-56 grid-cols-4 gap-1 overflow-y-auto">
        {found.map((name) => (
          <button
            key={name}
            type="button"
            title={text.pieces[name]}
            aria-label={text.pieces[name]}
            aria-pressed={name === piece}
            onClick={() => onPick(name)}
            className={`rounded-wiki flex h-14 items-center justify-center border p-1 ${name === piece ? "border-wiki-accent" : "border-wiki-border"}`}
          >
            {/* eslint-disable-next-line @next/next/no-img-element -- dibujos chicos, servidos tal cual */}
            <img
              src={imageOf(name)}
              alt=""
              loading="lazy"
              className="max-h-full max-w-full object-contain"
            />
          </button>
        ))}
      </div>
    </div>
  );
}
