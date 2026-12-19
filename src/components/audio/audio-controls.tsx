"use client";

import { PauseIcon } from "@/components/icons/pause";
import { PlayIcon } from "@/components/icons/play";
import { RepeatIcon } from "@/components/icons/repeat";
import { useEffect } from "react";
import { es } from "@/i18n/es";
import { formatTime } from "@/lib/audio/time";
import { type AudioOrigin, type AudioTrack, isCurrent, useAudioStore } from "@/stores/audio";

/**
 * Avisa al reproductor global de que esta vista (un bloque o una propiedad de audio) está en pantalla:
 * mientras haya una vista del origen de la pista a la vista, el mini-reproductor se esconde.
 */
export function useAudioView(viewKey: string): void {
  useEffect(() => useAudioStore.getState().registerView(viewKey), [viewKey]);
}

type ViewProps = {
  title: string;
  /** Esta vista es la que suena en el reproductor global: muestra la barra de progreso y el bucle. */
  connected: boolean;
  playing: boolean;
  time: number;
  duration: number;
  loop: boolean;
  failed?: boolean;
  /** Sin el título (la propiedad de la Infobox ya tiene su nombre al lado). */
  compact?: boolean;
  onPress: () => void;
  onSeek: (seconds: number) => void;
  onLoop: (loop: boolean) => void;
};

/** Los controles de un bloque o propiedad de audio (solo dibuja; el estado lo trae AudioControls). */
export function AudioControlsView({
  title,
  connected,
  playing,
  time,
  duration,
  loop,
  failed = false,
  compact = false,
  onPress,
  onSeek,
  onLoop,
}: ViewProps) {
  const showPause = connected && playing;
  return (
    <div className="flex flex-col gap-1">
      <div className="border-wiki-border bg-wiki-panel rounded-wiki flex flex-wrap items-center gap-2 border p-2 text-sm">
        <button
          type="button"
          aria-label={showPause ? es.audio.pause : es.audio.play}
          onClick={onPress}
          className="text-wiki-accent hover:text-wiki-text rounded-full p-1"
        >
          {showPause ? <PauseIcon size={18} /> : <PlayIcon size={18} />}
        </button>
        {!compact && (
          <span className="min-w-0 flex-1 truncate font-bold">{title || es.audio.untitled}</span>
        )}
        {connected && (
          <>
            <input
              type="range"
              aria-label={es.audio.progress}
              min={0}
              max={duration > 0 ? duration : 0}
              step={1}
              value={Math.min(time, duration > 0 ? duration : 0)}
              onChange={(event) => onSeek(Number(event.target.value))}
              className="accent-wiki-accent min-w-24 flex-1"
            />
            <span className="text-wiki-muted text-xs tabular-nums">
              {formatTime(time)} / {formatTime(duration)}
            </span>
            <button
              type="button"
              aria-label={es.audio.loop}
              aria-pressed={loop}
              onClick={() => onLoop(!loop)}
              className={`rounded-full p-1 ${loop ? "text-wiki-accent" : "text-wiki-muted hover:text-wiki-text"}`}
            >
              <RepeatIcon size={16} />
            </button>
          </>
        )}
      </div>
      {connected && failed && (
        <p role="status" className="text-wiki-danger text-xs">
          {es.audio.failed}
        </p>
      )}
    </div>
  );
}

/**
 * Play de un bloque o propiedad de audio. NO reproduce por su cuenta: le pide la pista al reproductor
 * global (una sola a la vez). Si esta vista es la que suena, muestra los controles conectados a él.
 */
export function AudioControls({
  track,
  origin,
  loop = false,
  compact = false,
}: {
  track: AudioTrack;
  origin: AudioOrigin;
  /** El «Repetir» configurado en el bloque: se aplica al empezar a sonar. */
  loop?: boolean;
  compact?: boolean;
}) {
  useAudioView(origin.viewKey);
  const connected = useAudioStore((state) => isCurrent(state, track.assetId, origin.viewKey));
  // Solo la vista que suena sigue el tiempo: las demás (p. ej. muchas celdas de audio de una tabla) no se redibujan
  // con cada tic del reproductor
  const playing = useAudioStore((state) => connected && state.playing);
  const time = useAudioStore((state) => (connected ? state.time : 0));
  const duration = useAudioStore((state) => (connected ? state.duration : 0));
  const storeLoop = useAudioStore((state) => connected && state.loop);
  const failed = useAudioStore((state) => connected && state.failed);

  return (
    <AudioControlsView
      title={track.title}
      connected={connected}
      playing={playing}
      time={time}
      duration={duration}
      loop={storeLoop}
      failed={failed}
      compact={compact}
      onPress={() => {
        const store = useAudioStore.getState();
        if (connected) store.toggle();
        else store.play(track, origin, { loop });
      }}
      onSeek={(seconds) => useAudioStore.getState().seek(seconds)}
      onLoop={(next) => useAudioStore.getState().setLoop(next)}
    />
  );
}
