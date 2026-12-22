import { isRealPlayFailure } from "@/lib/audio/play-error";
import { renderEffect, renderLoop, SAMPLE_RATE } from "./sounds";
import type { EffectKey, LoopKey } from "./tracks";

// El mezclador: varias pistas a la vez, cada una con su volumen, y fundidos al entrar y salir. Vive fuera de React, así
// la música no se corta al cambiar de pantalla. Los sonidos incluidos pasan por Web Audio; los archivos y la música
// libre, por un <audio> cada uno (se van leyendo de a poco, y su sitio no deja pasarlos por Web Audio).

export type Source =
  | { kind: "built"; key: LoopKey }
  | { kind: "file"; load: () => Promise<Blob> }
  | { kind: "url"; url: string };

type Voice = {
  fadeTo: (volume: number, seconds: number) => void;
  /** Cambió el volumen general. */
  refresh: () => void;
  pause: () => void;
  resume: () => void;
  stop: () => void;
};

const STEP_MS = 40;

export class Mixer {
  private context: AudioContext | null = null;
  private master: GainNode | null = null;
  private loops: GainNode | null = null;
  private buffers = new Map<string, AudioBuffer>();
  private voices = new Map<string, Voice>();
  private volume = 1;
  private paused = false;

  /** `report` avisa cuando un archivo o enlace empieza a sonar, o que no se pudo. */
  constructor(private report: (id: string, result: "playing" | "failed") => void) {}

  has(id: string) {
    return this.voices.has(id);
  }

  /** El navegador solo deja crear sonido tras un toque: se arma recién al usarlo. */
  private audio() {
    if (!this.context || !this.master || !this.loops) {
      this.context = new AudioContext();
      this.master = this.context.createGain();
      this.master.gain.value = this.volume;
      this.master.connect(this.context.destination);
      this.loops = this.context.createGain();
      this.loops.gain.value = this.paused ? 0 : 1;
      this.loops.connect(this.master);
    }
    if (this.context.state === "suspended") void this.context.resume();
    return { context: this.context, master: this.master, loops: this.loops };
  }

  private buffer(context: AudioContext, name: string, render: () => Float32Array<ArrayBuffer>) {
    let buffer = this.buffers.get(name);
    if (!buffer) {
      const samples = render();
      buffer = context.createBuffer(1, samples.length, SAMPLE_RATE);
      buffer.copyToChannel(samples, 0);
      this.buffers.set(name, buffer);
    }
    return buffer;
  }

  private ramp(gain: GainNode, to: number, seconds: number) {
    const now = this.context?.currentTime ?? 0;
    gain.gain.cancelScheduledValues(now);
    gain.gain.setValueAtTime(gain.gain.value, now);
    gain.gain.linearRampToValueAtTime(to, now + Math.max(0.03, seconds));
  }

  private builtVoice(key: LoopKey): Voice {
    const { context, loops } = this.audio();
    const gain = context.createGain();
    gain.gain.value = 0;
    gain.connect(loops);
    const node = context.createBufferSource();
    node.buffer = this.buffer(context, key, () => renderLoop(key));
    node.loop = true;
    node.connect(gain);
    node.start();
    return {
      fadeTo: (volume, seconds) => this.ramp(gain, volume, seconds),
      refresh: () => {},
      pause: () => {},
      resume: () => {},
      stop: () => {
        node.stop();
        gain.disconnect();
      },
    };
  }

  private elementVoice(id: string, source: Exclude<Source, { kind: "built" }>): Voice {
    const element = new Audio();
    element.loop = true;
    element.preload = "auto";
    let level = 0;
    let playing = false;
    let entrance = { volume: 0, seconds: 0 };
    let timer: number | undefined;
    let objectUrl: string | null = null;
    let stopped = false;
    const apply = () => {
      element.volume = Math.min(1, Math.max(0, level * this.volume));
    };
    const fail = () => {
      if (stopped) return;
      // Se saca para que un próximo intento empiece de nuevo
      if (this.voices.get(id) === voice) this.voices.delete(id);
      voice.stop();
      this.report(id, "failed");
    };
    const start = () => {
      if (stopped || this.paused || !element.src) return;
      element.play().catch((error: unknown) => {
        if (isRealPlayFailure(error)) fail();
      });
    };
    const voice: Voice = {
      fadeTo: (volume, seconds) => {
        // Mientras carga no hay nada que fundir: entra de a poco cuando de verdad empieza
        entrance = { volume, seconds: playing ? seconds : Math.max(seconds, entrance.seconds) };
        if (!playing) return;
        window.clearInterval(timer);
        const from = level;
        const began = performance.now();
        const step = () => {
          const part = seconds > 0 ? (performance.now() - began) / (seconds * 1000) : 1;
          level = part >= 1 ? volume : from + (volume - from) * part;
          apply();
          if (part >= 1) window.clearInterval(timer);
        };
        timer = window.setInterval(step, STEP_MS);
        step();
      },
      refresh: apply,
      pause: () => element.pause(),
      resume: start,
      stop: () => {
        stopped = true;
        window.clearInterval(timer);
        element.pause();
        element.removeAttribute("src");
        element.load();
        if (objectUrl) URL.revokeObjectURL(objectUrl);
      },
    };
    element.addEventListener("error", fail);
    element.addEventListener("playing", () => {
      if (playing || stopped) return;
      playing = true;
      voice.fadeTo(entrance.volume, entrance.seconds);
      this.report(id, "playing");
    });
    apply();
    if (source.kind === "url") {
      element.src = source.url;
      start();
    } else {
      source.load().then((file) => {
        if (stopped) return;
        objectUrl = URL.createObjectURL(file);
        element.src = objectUrl;
        start();
      }, fail);
    }
    return voice;
  }

  play(id: string, source: Source, volume: number, fade: number) {
    let voice = this.voices.get(id);
    if (!voice) {
      voice = source.kind === "built" ? this.builtVoice(source.key) : this.elementVoice(id, source);
      this.voices.set(id, voice);
    }
    voice.fadeTo(volume, fade);
  }

  setVolume(id: string, volume: number) {
    this.voices.get(id)?.fadeTo(volume, 0);
  }

  /** La saca con un fundido. Si vuelve antes de apagarse, entra otra desde cero. */
  stop(id: string, fade: number) {
    const voice = this.voices.get(id);
    if (!voice) return;
    this.voices.delete(id);
    if (this.paused || fade <= 0) return voice.stop();
    voice.fadeTo(0, fade);
    window.setTimeout(voice.stop, fade * 1000 + 100);
  }

  setMaster(volume: number) {
    this.volume = volume;
    if (this.master) this.ramp(this.master, volume, 0);
    this.voices.forEach((voice) => voice.refresh());
  }

  setPaused(paused: boolean) {
    this.paused = paused;
    if (this.loops) this.ramp(this.loops, paused ? 0 : 1, 0.3);
    this.voices.forEach((voice) => (paused ? voice.pause() : voice.resume()));
  }

  /** Un efecto suena encima de todo, aunque la música esté en pausa. Devuelve cuánto dura. */
  effect(key: EffectKey): number {
    const { context, master } = this.audio();
    const node = context.createBufferSource();
    node.buffer = this.buffer(context, `effect:${key}`, () => renderEffect(key));
    node.connect(master);
    node.start();
    return node.buffer.duration;
  }
}
