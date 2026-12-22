"use client";

import { ArrowBendUpLeftIcon } from "@/components/icons/arrow-bend-up-left";
import { PauseIcon } from "@/components/icons/pause";
import { PlayIcon } from "@/components/icons/play";
import { RepeatIcon } from "@/components/icons/repeat";
import { SpeakerHighIcon } from "@/components/icons/speaker-high";
import { XIcon } from "@/components/icons/x";
import Link from "next/link";
import { es } from "@/i18n/es";
import { formatTime } from "@/lib/audio/time";

type Props = {
  title: string;
  coverUrl: string | null;
  originHref: string;
  originLabel: string;
  playing: boolean;
  time: number;
  duration: number;
  volume: number;
  loop: boolean;
  failed: boolean;
  onToggle: () => void;
  onSeek: (seconds: number) => void;
  onVolume: (volume: number) => void;
  onLoop: (loop: boolean) => void;
  onClose: () => void;
};

// El mini-reproductor flotante (AUD-03): abajo a la izquierda; en el móvil, encima de la barra de abajo.
// Usa los tokens del tema, como el resto del mundo.
export function MiniPlayerView({
  title,
  coverUrl,
  originHref,
  originLabel,
  playing,
  time,
  duration,
  volume,
  loop,
  failed,
  onToggle,
  onSeek,
  onVolume,
  onLoop,
  onClose,
}: Props) {
  const max = duration > 0 ? duration : 0;
  return (
    <aside
      aria-label={es.audio.player}
      className="border-wiki-border bg-wiki-panel text-wiki-text rounded-wiki wiki-surface wiki-shadow fixed right-2 bottom-[calc(7rem+var(--music-bar,0px))] left-2 z-50 flex flex-col gap-2 p-3 md:right-auto md:bottom-[calc(1rem+var(--music-bar,0px))] md:left-4 md:w-80"
    >
      <div className="flex items-center gap-2">
        {coverUrl && (
          // eslint-disable-next-line @next/next/no-img-element -- la ruta estable redirige a una URL firmada
          <img src={coverUrl} alt="" className="rounded-wiki h-10 w-10 shrink-0 object-cover" />
        )}
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-bold">{title || es.audio.untitled}</p>
          <Link
            href={originHref}
            className="text-wiki-link flex items-center gap-1 truncate text-xs hover:underline"
            title={originLabel}
          >
            <ArrowBendUpLeftIcon size={12} aria-hidden /> {es.audio.back}
          </Link>
        </div>
        <button
          type="button"
          aria-label={es.audio.close}
          onClick={onClose}
          className="text-wiki-muted hover:text-wiki-text"
        >
          <XIcon size={16} />
        </button>
      </div>
      <div className="flex items-center gap-2">
        <button
          type="button"
          aria-label={playing ? es.audio.pause : es.audio.play}
          onClick={onToggle}
          className="text-wiki-accent hover:text-wiki-text rounded-full p-1"
        >
          {playing ? <PauseIcon size={20} /> : <PlayIcon size={20} />}
        </button>
        <input
          type="range"
          aria-label={es.audio.progress}
          min={0}
          max={max}
          step={1}
          value={Math.min(time, max)}
          onChange={(event) => onSeek(Number(event.target.value))}
          className="accent-wiki-accent min-w-0 flex-1"
        />
        <span className="text-wiki-muted text-xs tabular-nums">{formatTime(time)}</span>
      </div>
      <div className="flex items-center gap-2">
        <SpeakerHighIcon size={16} className="text-wiki-muted" aria-hidden />
        <input
          type="range"
          aria-label={es.audio.volume}
          min={0}
          max={1}
          step={0.05}
          value={volume}
          onChange={(event) => onVolume(Number(event.target.value))}
          className="accent-wiki-accent min-w-0 flex-1"
        />
        <button
          type="button"
          aria-label={es.audio.loop}
          aria-pressed={loop}
          onClick={() => onLoop(!loop)}
          className={`rounded-full p-1 ${loop ? "text-wiki-accent" : "text-wiki-muted hover:text-wiki-text"}`}
        >
          <RepeatIcon size={16} />
        </button>
      </div>
      <div aria-live="polite">
        {failed && <p className="text-wiki-danger text-xs">{es.audio.failed}</p>}
      </div>
    </aside>
  );
}
