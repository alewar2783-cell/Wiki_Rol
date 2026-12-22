"use client";

import { preconnect } from "react-dom";
import { useDeferredValue, useEffect, useRef, useState } from "react";
import type { IconComponent } from "@/components/icons/icon";
import { FolderOpenIcon } from "@/components/icons/folder-open";
import { PlayIcon } from "@/components/icons/play";
import { StopFillIcon } from "@/components/icons/stop-fill";
import { WarningIcon } from "@/components/icons/warning";
import { es } from "@/i18n/es";
import { formatTime } from "@/lib/audio/time";
import { canPickFolder } from "@/lib/music/folder";
import {
  CATALOG_URL,
  FREE_CREDIT,
  type FreeSong,
  freeTrack,
  type Moment,
  MOMENT_KEYS,
  parseCatalog,
  searchSongs,
} from "@/lib/music/free-music";
import { BUILT_TRACKS, type Track } from "@/lib/music/tracks";
import { fold } from "@/lib/panels/sort";
import { useMusicStore } from "@/stores/music";
import { FreeCredit } from "./parts";

const t = es.music;
const PAGE = 60;
const input =
  "border-wiki-glass-line bg-wiki-control rounded-wiki h-11 w-full border px-3 text-base md:h-9 md:text-sm";

/** De dónde se eligen las pistas: las incluidas, la carpeta de la PC y la música libre. */
export function Library() {
  const [source, setSource] = useState<"mine" | "free">("mine");
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-bold">{t.library.title}</h2>
        <div role="group" aria-label={t.library.source} className="flex gap-1">
          {(["mine", "free"] as const).map((one) => (
            <Chip key={one} on={source === one} onClick={() => setSource(one)}>
              {t.library.sources[one]}
            </Chip>
          ))}
        </div>
      </div>
      {source === "mine" ? <Mine /> : <Free />}
    </>
  );
}

const Chip = ({
  on,
  onClick,
  children,
}: {
  on: boolean;
  onClick: () => void;
  children: string;
}) => (
  <button
    type="button"
    aria-pressed={on}
    onClick={onClick}
    className={`h-11 shrink-0 rounded-full border px-3 text-[13px] font-bold md:h-8 ${on ? "border-wiki-glass-line-strong bg-wiki-selected text-wiki-text" : "text-wiki-muted hover:text-wiki-text border-transparent"}`}
  >
    {children}
  </button>
);

function Mine() {
  const folder = useMusicStore((state) => state.folder);
  const lastFolder = useMusicStore((state) => state.lastFolder);
  const reading = useMusicStore((state) => state.readingFolder);
  const { chooseFolder, reconnectFolder, takeFiles } = useMusicStore.getState();
  const [query, setQuery] = useState("");
  const picker = useRef<HTMLInputElement>(null);

  const choose = () => {
    if (canPickFolder()) return void chooseFolder();
    // Sin ese permiso: en la PC se elige la carpeta entera; en el celular, las canciones
    const field = picker.current;
    if (!field) return;
    field.webkitdirectory = !window.matchMedia("(pointer: coarse)").matches;
    field.click();
  };
  const needle = fold(query.trim());
  const match = (one: Track) => fold(`${one.name} ${one.group}`).includes(needle);
  const mine = (folder?.tracks ?? []).filter(match);
  const built = BUILT_TRACKS.filter(match);

  return (
    <>
      <div className="flex flex-wrap items-center gap-2.5">
        <FolderOpenIcon size={22} className="text-wiki-accent shrink-0" />
        <span className="min-w-28 flex-1">
          <b className="block truncate text-sm">{folder?.name ?? t.library.noFolder}</b>
          <small className="text-wiki-muted block text-xs">
            {folder ? t.library.count(folder.tracks.length) : t.library.stays}
          </small>
        </span>
        <button
          type="button"
          disabled={reading}
          onClick={choose}
          className={`btn btn-sm min-h-11 md:min-h-0 ${folder || lastFolder ? "" : "btn-primary"}`}
        >
          {reading ? t.library.reading : folder ? t.library.change : t.library.choose}
        </button>
        <input
          ref={picker}
          type="file"
          multiple
          accept="audio/*"
          hidden
          aria-label={t.library.choose}
          onChange={(event) => {
            takeFiles([...(event.target.files ?? [])]);
            event.target.value = "";
          }}
        />
      </div>
      {lastFolder && !folder && (
        <button
          type="button"
          disabled={reading}
          onClick={() => void reconnectFolder()}
          className="btn btn-primary min-h-11 w-full"
        >
          {t.library.reconnect(lastFolder.name)}
        </button>
      )}
      <input
        type="search"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        placeholder={t.library.search}
        aria-label={t.library.search}
        className={input}
      />
      <Results
        key={`${needle}:${folder?.name ?? ""}`}
        tracks={[...mine, ...built]}
        empty={t.library.none}
        grouped
      />
    </>
  );
}

/** La lista de pistas, de a tramos: una carpeta puede tener miles. */
function Results({
  tracks,
  empty,
  grouped = false,
  detail,
}: {
  tracks: Track[];
  empty: string;
  grouped?: boolean;
  detail?: (index: number) => string;
}) {
  const [shown, setShown] = useState(PAGE);
  const mix = useMusicStore((state) => state.mix);
  const failed = useMusicStore((state) => state.failed);
  const { toggleTrack } = useMusicStore.getState();
  if (tracks.length === 0) return <p className="text-wiki-muted py-3 text-sm">{empty}</p>;
  return (
    <div className="pane-lg:min-h-0 pane-lg:flex-1 pane-lg:overflow-y-auto -mx-1.5">
      <ul>
        {tracks.slice(0, shown).map((track, i) => {
          const on = mix.some((one) => one.id === track.id);
          const Icon: IconComponent = failed.has(track.id)
            ? WarningIcon
            : on
              ? StopFillIcon
              : PlayIcon;
          return (
            <li key={track.id}>
              {grouped && track.group !== tracks[i - 1]?.group && (
                <h3 className="text-wiki-muted px-2 pt-2.5 pb-1 text-[13px] font-bold">
                  {track.group}
                </h3>
              )}
              <button
                type="button"
                aria-pressed={on}
                onClick={() => toggleTrack(track)}
                className={`rounded-wiki flex min-h-11 w-full items-center gap-2.5 px-2 text-left text-sm font-semibold md:min-h-9 ${on ? "text-wiki-accent bg-[color-mix(in_srgb,var(--wiki-accent)_14%,transparent)]" : "hover:bg-wiki-hover"}`}
              >
                <Icon size={15} className="shrink-0" />
                <span className="min-w-0 flex-1 truncate">{track.name}</span>
                {detail && (
                  <small className="text-wiki-muted font-normal tabular-nums">{detail(i)}</small>
                )}
              </button>
            </li>
          );
        })}
      </ul>
      {tracks.length > shown && (
        <button
          type="button"
          onClick={() => setShown(shown + PAGE)}
          className="btn btn-quiet mt-1 min-h-11 w-full"
        >
          {t.library.more(tracks.length - shown)}
        </button>
      )}
    </div>
  );
}

// El catálogo se baja una vez, y solo si alguien abre «Música libre»
let catalog: Promise<FreeSong[]> | null = null;
function loadCatalog() {
  catalog ??= fetch(CATALOG_URL)
    .then((response) => {
      if (!response.ok) throw new Error(`catálogo: ${response.status}`);
      return response.json();
    })
    .then(parseCatalog);
  catalog.catch(() => (catalog = null)); // si falló, la próxima vez se intenta de nuevo
  return catalog;
}

function Free() {
  const [songs, setSongs] = useState<FreeSong[] | "failed" | null>(null);
  const [moment, setMoment] = useState<Moment | null>("tavern");
  const [query, setQuery] = useState("");
  const search = useDeferredValue(query);
  useEffect(() => {
    let alive = true;
    preconnect(FREE_CREDIT.site); // su sitio tarda en atender: se llama antes de que elijan
    loadCatalog().then(
      (all) => alive && setSongs(all),
      () => alive && setSongs("failed"),
    );
    return () => {
      alive = false;
    };
  }, []);

  if (songs === "failed") return <p className="text-wiki-danger text-sm">{t.free.failed}</p>;
  if (!songs) return <p className="text-wiki-muted text-sm">{es.panel.loading}</p>;
  const found = searchSongs(songs, search, moment);
  return (
    <>
      <input
        type="search"
        value={query}
        onChange={(event) => {
          setQuery(event.target.value);
          if (event.target.value) setMoment(null); // buscar es en todo el catálogo
        }}
        placeholder={t.free.search}
        aria-label={t.free.search}
        className={input}
      />
      <div role="group" aria-label={t.free.moment} className="-mx-1 flex flex-wrap gap-0.5">
        {MOMENT_KEYS.map((one) => (
          <Chip
            key={one}
            on={moment === one}
            onClick={() => setMoment(moment === one ? null : one)}
          >
            {t.free.moments[one]}
          </Chip>
        ))}
      </div>
      <Results
        key={`${moment}:${search}`}
        tracks={found.map((song) => freeTrack(song, t.library.sources.free))}
        empty={t.free.none}
        detail={(i) => formatTime(found[i]?.seconds ?? 0)}
      />
      <p className="text-wiki-muted text-xs">
        {t.free.credit} <FreeCredit />. {t.free.online}
      </p>
    </>
  );
}
