import type { EffectKey, LoopKey } from "./tracks";

// Los sonidos incluidos los calcula el navegador: no pesan nada, no hay que bajarlos y andan sin conexión.
// Cada receta devuelve muestras de audio. Las de LoopKey se repiten sin que se note el corte.

export const SAMPLE_RATE = 22050;
type Samples = Float32Array<ArrayBuffer>;

const TAU = Math.PI * 2;
const noiseAt = () => Math.random() * 2 - 1;
const blank = (seconds: number): Samples => new Float32Array(Math.round(seconds * SAMPLE_RATE));
const hz = (note: number) => 440 * 2 ** ((note - 69) / 12);

/** Llena de a una muestra; `t` son segundos. */
function fill(seconds: number, at: (t: number, i: number) => number): Samples {
  const out = blank(seconds);
  for (let i = 0; i < out.length; i++) out[i] = at(i / SAMPLE_RATE, i);
  return out;
}
const noise = (seconds: number) => fill(seconds, noiseAt);
const shape = (samples: Samples, gain: (t: number) => number) => {
  for (let i = 0; i < samples.length; i++) samples[i]! *= gain(i / SAMPLE_RATE);
  return samples;
};
/** Deja pasar los graves: cuanto más chico `k`, más grave. */
function lowPass(samples: Samples, k: number): Samples {
  for (let pass = 0; pass < 2; pass++) {
    let y = 0;
    for (let i = 0; i < samples.length; i++) {
      y += k * (samples[i]! - y);
      samples[i] = y;
    }
  }
  return samples;
}
/** Suma un sonido adentro de otro; lo que se pasa del final sigue desde el principio. */
function mix(into: Samples, part: Samples, at = 0, gain = 1): Samples {
  const start = Math.round(at * SAMPLE_RATE);
  for (let i = 0; i < part.length; i++) into[(start + i) % into.length]! += part[i]! * gain;
  return into;
}
function normalize(samples: Samples, peak: number): Samples {
  const max = samples.reduce((top, one) => Math.max(top, Math.abs(one)), 0) || 1;
  return shape(samples, () => peak / max);
}
/** Une el final con el principio para repetirlo sin corte. */
function seamless(samples: Samples, seconds = 0.6): Samples {
  const overlap = Math.round(seconds * SAMPLE_RATE);
  const out = samples.slice(0, samples.length - overlap);
  for (let i = 0; i < overlap; i++) {
    const x = i / overlap;
    out[i] = samples[i]! * Math.sqrt(x) + samples[out.length + i]! * Math.sqrt(1 - x);
  }
  return out;
}

/** Cuerda pulsada (Karplus-Strong). */
function pluck(frequency: number, seconds = 2.2, bright = 0.5): Samples {
  const size = Math.round(SAMPLE_RATE / frequency);
  const ring = noise(size / SAMPLE_RATE + 1 / SAMPLE_RATE);
  return fill(seconds, (_, i) => {
    const j = i % size;
    const value = ring[j]!;
    ring[j] = 0.996 * (bright * value + (1 - bright) * ring[(j + 1) % size]!);
    return value;
  });
}
function drum(frequency: number, seconds = 0.5): Samples {
  let phase = 0;
  return fill(seconds, (t) => {
    phase += (TAU * frequency * (1 + 2.4 * Math.exp(-t * 32))) / SAMPLE_RATE;
    return Math.sin(phase) * Math.exp(-t * 8) + noiseAt() * 0.18 * Math.exp(-t * 60);
  });
}
/** Una nota larga que entra y sale despacio. */
const pad = (frequency: number, seconds: number) =>
  fill(seconds, (t) => {
    const swell = Math.sin((Math.PI * t) / seconds) ** 1.2;
    const w = TAU * frequency * t;
    return swell * (Math.sin(w) + 0.4 * Math.sin(w * 2.003) + 0.25 * Math.sin(w * 1.004));
  });
/** Muchos ruiditos al azar sobre un fondo. */
function scatter(into: Samples, count: number, grain: () => Samples): Samples {
  const seconds = into.length / SAMPLE_RATE;
  for (let i = 0; i < count; i++) mix(into, grain(), Math.random() * seconds);
  return into;
}

const LOOP_RECIPES: Record<LoopKey, () => Samples> = {
  rain() {
    const hiss = noise(9);
    const low = lowPass(hiss.slice(), 0.35);
    for (let i = 0; i < hiss.length; i++) hiss[i] = (hiss[i]! - low[i]!) * 0.25 + low[i]! * 0.5;
    scatter(hiss, 240, () => {
      const f = 900 + Math.random() * 2200;
      return fill(0.012, (t) => Math.sin(TAU * f * t) * Math.exp(-t * 440) * 0.3);
    });
    return seamless(normalize(hiss, 0.5));
  },
  wind: () =>
    seamless(
      normalize(
        shape(
          lowPass(noise(12), 0.035),
          (t) => 0.55 + 0.45 * Math.sin((TAU * t) / 5.7) * Math.sin((TAU * t) / 3.1),
        ),
        0.7,
      ),
    ),
  campfire() {
    const base = normalize(lowPass(noise(9), 0.06), 0.22);
    scatter(base, 130, () => {
      const strength = Math.random() ** 3;
      const decay = SAMPLE_RATE / (30 + 90 * strength);
      return fill(0.022, (t) => noiseAt() * strength * Math.exp(-t * decay));
    });
    return seamless(normalize(base, 0.65));
  },
  waves: () =>
    seamless(
      normalize(
        shape(
          lowPass(noise(12.6), 0.14),
          (t) => 0.12 + 0.88 * Math.sin((Math.PI * (t % 6)) / 6) ** 3,
        ),
        0.6,
      ),
    ),
  cave() {
    const base = normalize(lowPass(noise(12), 0.01), 0.35);
    for (let k = 0; k < 7; k++) {
      const f = 700 + Math.random() * 700;
      const drip = fill(0.07, (t) => Math.sin(TAU * f * (1 + t * 2.4) * t) * Math.exp(-t * 85));
      const at = k * 1.6 + Math.random();
      for (let echo = 0; echo < 4; echo++)
        mix(base, drip, at + echo * 0.24, 0.4 / (1 + echo * 1.8));
    }
    return seamless(normalize(base, 0.5));
  },
  tavern() {
    const out = blank(9.6);
    const chords = [
      [57, 64, 69, 72, 76],
      [55, 62, 67, 71, 74],
      [53, 60, 65, 69, 72],
      [52, 59, 64, 68, 71],
    ];
    const order = [0, 2, 3, 4, 3, 2, 1, 2];
    chords.forEach((chord, bar) =>
      order.forEach((note, step) =>
        mix(out, pluck(hz(chord[note]!), 1.6), bar * 2.4 + step * 0.3, step ? 0.6 : 1),
      ),
    );
    return normalize(out, 0.55);
  },
  road() {
    const out = blank(12);
    const melody = [62, 66, 69, 74, 73, 69, 67, 71, 74, 71, 69, 66];
    const times = [0, 0.75, 1.5, 2.25, 3, 4.5, 6, 6.75, 7.5, 8.25, 9, 10.5];
    melody.forEach((note, i) => mix(out, pluck(hz(note), 2.6), times[i], 0.8));
    [50, 50, 43, 45].forEach((note, i) => {
      mix(out, pad(hz(note), 3.8), i * 3, 0.2);
      mix(out, pad(hz(note + 7), 3.8), i * 3, 0.14);
    });
    return normalize(out, 0.55);
  },
  march() {
    const out = blank(9.6);
    [45, 45, 41, 43].forEach((root, bar) => {
      for (let step = 0; step < 8; step++) {
        const at = bar * 2.4 + step * 0.3;
        if ([0, 3, 4, 6].includes(step)) mix(out, drum(52), at, step ? 0.7 : 1);
        mix(out, pluck(hz(root + (step % 4 === 3 ? 3 : 0)), 0.5, 0.35), at, 0.55);
      }
      mix(out, pad(hz(root + 12), 2.9), bar * 2.4, 0.12);
      mix(out, pad(hz(root + 19), 2.9), bar * 2.4, 0.09);
    });
    return normalize(out, 0.75);
  },
  mystery() {
    const out = blank(16);
    const chords = [
      [45, 57, 60, 64],
      [41, 56, 60, 63],
      [43, 55, 58, 65],
      [40, 56, 59, 64],
    ];
    chords.forEach((chord, bar) => {
      for (const note of chord) mix(out, pad(hz(note), 5.5), bar * 4, 0.2);
      mix(out, pluck(hz(chord[3]! + 12), 2.5), bar * 4 + 1.5, 0.25);
    });
    return normalize(out, 0.5);
  },
};

const EFFECT_RECIPES: Record<EffectKey, () => Samples> = {
  thunder: () =>
    normalize(
      shape(
        lowPass(noise(4), 0.05),
        (t) => Math.min(1, t * 30) * Math.exp(-t * 1.3) * (1 + 0.7 * Math.sin(t * 19)),
      ),
      0.95,
    ),
  swords: () =>
    normalize(
      fill(1.3, (t) => {
        const ring = [2130, 3370, 4710, 5890].reduce(
          (sum, f, i) => sum + Math.sin(TAU * f * t) * Math.exp(-t * (6 + i * 2.7)),
          0,
        );
        return ring + noiseAt() * 1.6 * Math.exp(-t * 60);
      }),
      0.5,
    ),
  bell: () => {
    const partials = [
      [0.5, 0.6, 0.8],
      [1, 1, 1.1],
      [1.19, 0.5, 1.6],
      [1.5, 0.4, 2],
      [2, 0.5, 2.4],
      [2.74, 0.3, 4],
    ] as const;
    return normalize(
      fill(4, (t) =>
        partials.reduce(
          (sum, [ratio, gain, decay]) =>
            sum + gain * Math.sin(TAU * 330 * ratio * t) * Math.exp(-t * decay),
          0,
        ),
      ),
      0.6,
    );
  },
  door() {
    let phase = 0;
    const creak = fill(1.8, (t) => {
      phase += (70 + 55 * Math.sin(t * 5) + 30 * Math.sin(t * 13)) / SAMPLE_RATE;
      const grind = (phase % 1 < 0.12 ? 1 : -0.1) * (0.6 + 0.4 * noiseAt());
      return grind * Math.sin((Math.PI * t) / 1.8);
    });
    return normalize(mix(lowPass(creak, 0.4), drum(75, 0.2), 1.59, 1.2), 0.6);
  },
  roar() {
    let phase = 0;
    const growl = fill(2.2, (t) => {
      phase += (95 - 24 * t + 14 * Math.sin(t * 60)) / SAMPLE_RATE;
      return ((phase % 1) * 2 - 1 + noiseAt() * 0.7) * Math.sin((Math.PI * t) / 2.2) ** 0.6;
    });
    return normalize(lowPass(growl, 0.16), 0.9);
  },
  dice() {
    const out = blank(1.1);
    [0, 0.09, 0.16, 0.27, 0.36, 0.5, 0.58, 0.72].forEach((at, i) => {
      const f = 1500 + Math.random() * 1300;
      const knock = fill(
        0.017,
        (t) => (Math.sin(TAU * f * t) + noiseAt() * 0.5) * Math.exp(-t * 367),
      );
      mix(out, knock, at, 1 - i * 0.09);
    });
    return normalize(out, 0.7);
  },
  heartbeat: () =>
    normalize(mix(mix(blank(1), drum(44, 0.4), 0, 1), drum(38, 0.4), 0.26, 0.7), 0.95),
  spell() {
    const out = blank(2.2);
    [74, 78, 81, 86, 90, 93].forEach((note, i) => {
      const f = hz(note);
      const chime = fill(1.6, (t) => {
        const wobble = 2 * Math.sin(TAU * f * 2 * t) * Math.exp(-t * 5);
        return Math.sin(TAU * f * t + wobble) * Math.exp(-t * 3.2);
      });
      mix(out, chime, i * 0.07);
    });
    return normalize(out, 0.5);
  },
};

export const renderLoop = (key: LoopKey) => LOOP_RECIPES[key]();
export const renderEffect = (key: EffectKey) => EFFECT_RECIPES[key]();
