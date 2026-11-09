"use client";

import { useEffect, useRef } from "react";
import { useShallow } from "zustand/react/shallow";
import { loadSavedPlayer, savePlayer } from "@/lib/audio/persist";
import { isRealPlayFailure } from "@/lib/audio/play-error";
import { audioUrl, selectMiniVisible, useAudioStore } from "@/stores/audio";
import { MiniPlayerView } from "./mini-player";

const SAVE_EVERY_MS = 5000;

const storage = (): Storage | null => {
  try {
    return window.localStorage;
  } catch {
    return null; // modo privado o almacenamiento bloqueado: el reproductor funciona igual
  }
};

/** Guarda el volumen y la pista actual (con su minuto) para volver a verla en pausa tras recargar. */
function persist() {
  const { volume, track, origin, time } = useAudioStore.getState();
  savePlayer(storage(), {
    volume,
    track:
      track && origin
        ? {
            worldSlug: track.worldSlug,
            assetId: track.assetId,
            title: track.title,
            coverAssetId: track.coverAssetId,
            originHref: origin.href,
            originLabel: origin.label,
            viewKey: origin.viewKey,
            time,
          }
        : null,
  });
}

/**
 * El único <audio> de toda la app (STRUCTURE §7). Vive en el layout raíz, que no se desmonta al navegar:
 * por eso el audio sigue sonando al cambiar de página. Cumple lo que dice el store y le avisa de lo que
 * pasa (tiempo, errores). Además dibuja el mini-reproductor cuando el bloque de origen no está a la vista.
 */
export function AudioPlayerHost() {
  const audioRef = useRef<HTMLAudioElement>(null);
  // Hasta recuperar lo guardado no se guarda nada: no se pisa lo recordado con un reproductor vacío
  const restored = useRef(false);
  const assetId = useAudioStore((state) => state.track?.assetId ?? null);
  const playing = useAudioStore((state) => state.playing);
  const volume = useAudioStore((state) => state.volume);
  const loop = useAudioStore((state) => state.loop);
  const pendingSeek = useAudioStore((state) => state.pendingSeek);
  const reloads = useAudioStore((state) => state.reloads);

  // Al cargar la app: recuperar el volumen y la última pista (en pausa)
  useEffect(() => {
    useAudioStore.getState().restore(loadSavedPlayer(storage()));
    restored.current = true;
    // El service worker guarda cada audio una vez por dispositivo (public/sw.js); sin él todo sigue funcionando
    if ("serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js").catch(() => {});
  }, []);

  // La pista cambió (o se cerró): apuntar el <audio> a su dirección estable
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    const { track } = useAudioStore.getState();
    if (track) {
      audio.src = audioUrl(track);
    } else {
      audio.pause();
      audio.removeAttribute("src");
      audio.load();
    }
  }, [assetId, reloads]);

  // Play / pausa
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio || !assetId) return;
    if (playing) {
      audio.play().catch((error: unknown) => {
        // El navegador no dejó (sin gesto) o el archivo no se pudo leer. Un play() interrumpido por una pausa o por
        // otra pista no es un fallo.
        if (isRealPlayFailure(error)) useAudioStore.getState().fail();
      });
    } else {
      audio.pause();
    }
  }, [playing, assetId]);

  useEffect(() => {
    if (audioRef.current) audioRef.current.volume = volume;
  }, [volume]);

  useEffect(() => {
    if (audioRef.current) audioRef.current.loop = loop;
  }, [loop]);

  // Un salto pedido: el <audio> lo hace y el store lo da por cumplido
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio || pendingSeek === null) return;
    audio.currentTime = pendingSeek;
    useAudioStore.getState().clearSeek();
  }, [pendingSeek, assetId]);

  // Recordar volumen y pista: al pausar, al cambiar el volumen o de pista, y cada 5 s sonando
  useEffect(() => {
    if (!restored.current) return;
    persist();
    if (!playing) return;
    const timer = window.setInterval(persist, SAVE_EVERY_MS);
    return () => window.clearInterval(timer);
  }, [playing, volume, assetId]);

  const mini = useAudioStore(selectMiniVisible);
  const view = useAudioStore(
    useShallow((state) => ({
      track: state.track,
      origin: state.origin,
      time: state.time,
      duration: state.duration,
      failed: state.failed,
    })),
  );

  return (
    <>
      <audio
        ref={audioRef}
        preload="none"
        onTimeUpdate={(event) =>
          useAudioStore
            .getState()
            .tick(event.currentTarget.currentTime, event.currentTarget.duration || 0)
        }
        onLoadedMetadata={(event) =>
          useAudioStore
            .getState()
            .tick(event.currentTarget.currentTime, event.currentTarget.duration || 0)
        }
        onEnded={() => useAudioStore.getState().pause()}
        onError={() => {
          // sin pista no hay error que contar (al cerrar se quita el src)
          if (useAudioStore.getState().track) useAudioStore.getState().fail();
        }}
        onPlay={() => {
          if (!useAudioStore.getState().playing) useAudioStore.setState({ playing: true });
        }}
        onPause={(event) => {
          // pausa que no viene de nuestros botones (teclas multimedia, otra app): el store la sigue
          if (!event.currentTarget.ended && useAudioStore.getState().playing && assetId) {
            useAudioStore.getState().pause();
          }
        }}
      />
      {mini && view.track && view.origin && (
        <MiniPlayerView
          title={view.track.title}
          coverUrl={
            view.track.coverAssetId
              ? `/w/${view.track.worldSlug}/imagen/${view.track.coverAssetId}?t=thumb`
              : null
          }
          originHref={view.origin.href}
          originLabel={view.origin.label}
          playing={playing}
          time={view.time}
          duration={view.duration}
          volume={volume}
          loop={loop}
          failed={view.failed}
          onToggle={() => useAudioStore.getState().toggle()}
          onSeek={(seconds) => useAudioStore.getState().seek(seconds)}
          onVolume={(next) => useAudioStore.getState().setVolume(next)}
          onLoop={(next) => useAudioStore.getState().setLoop(next)}
          onClose={() => useAudioStore.getState().close()}
        />
      )}
    </>
  );
}
