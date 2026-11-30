import type { Music } from "./spec.js";

// Background music composed for each video: no catalogue, no rights to clear. A few synthesized
// instruments play a four-chord loop; the style sets the tempo and the arrangement.

export const SAMPLE_RATE = 44_100;

type Style = Exclude<Music, "none">;

interface Arrangement {
  bpm: number;
  /** Beats per chord. */
  chordBeats: number;
  pad: number;
  arpeggio: number;
  /** Notes per beat for the arpeggio. */
  arpeggioRate: number;
  bass: number;
  kick: number;
  hat: number;
  /** Bars before the drums come in. */
  drumsFrom: number;
}

const ARRANGEMENTS: Record<Style, Arrangement> = {
  calm: { bpm: 72, chordBeats: 8, pad: 0.22, arpeggio: 0.1, arpeggioRate: 1, bass: 0.12, kick: 0, hat: 0, drumsFrom: 0 },
  upbeat: { bpm: 116, chordBeats: 4, pad: 0.1, arpeggio: 0.12, arpeggioRate: 2, bass: 0.2, kick: 0.5, hat: 0.06, drumsFrom: 0 },
  inspiring: { bpm: 88, chordBeats: 4, pad: 0.16, arpeggio: 0.14, arpeggioRate: 2, bass: 0.14, kick: 0.32, hat: 0.03, drumsFrom: 4 },
};

// I – V – vi – IV in C major, as MIDI notes.
const CHORDS = [
  { notes: [60, 64, 67], bass: 36 },
  { notes: [55, 59, 62], bass: 43 },
  { notes: [57, 60, 64], bass: 45 },
  { notes: [53, 57, 60], bass: 41 },
];

const frequency = (midi: number) => 440 * 2 ** ((midi - 69) / 12);

/** A tiny deterministic random source: the same video always gets the same music. */
function random(seed: number) {
  let state = seed >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 2 ** 32;
  };
}

/** Adds a note to the stereo buffers. */
function addNote(
  out: [Float32Array, Float32Array],
  start: number,
  seconds: number,
  voice: (t: number) => number,
  gain: number,
  pan = 0,
) {
  const from = Math.max(0, Math.floor(start * SAMPLE_RATE));
  const to = Math.min(out[0].length, Math.floor((start + seconds) * SAMPLE_RATE));
  const left = gain * Math.cos(((pan + 1) * Math.PI) / 4);
  const right = gain * Math.sin(((pan + 1) * Math.PI) / 4);
  for (let i = from; i < to; i++) {
    const value = voice(i / SAMPLE_RATE - start);
    out[0][i] += value * left;
    out[1][i] += value * right;
  }
}

const TAU = Math.PI * 2;

/** Warm sustained chord: two slightly detuned sines, slow attack and release. */
const pad = (f: number, seconds: number) => (t: number) => {
  const envelope = Math.min(1, t / 1.2) * Math.min(1, (seconds - t) / 1.5);
  return envelope * 0.5 * (Math.sin(TAU * f * 1.003 * t) + Math.sin(TAU * f * 0.997 * t));
};

/** Plucked note, a little like a soft piano. */
const pluck = (f: number) => (t: number) => {
  const envelope = Math.min(1, t / 0.005) * Math.exp(-t * 4.5);
  return envelope * (Math.sin(TAU * f * t) + 0.35 * Math.sin(TAU * 2 * f * t) * Math.exp(-t * 6) + 0.12 * Math.sin(TAU * 3 * f * t) * Math.exp(-t * 9));
};

const bassNote = (f: number) => (t: number) => {
  const envelope = Math.min(1, t / 0.01) * Math.exp(-t * 2.2);
  return envelope * (Math.sin(TAU * f * t) + 0.25 * Math.sin(TAU * 2 * f * t));
};

const kick = (t: number) => {
  const pitch = 45 + 75 * Math.exp(-t * 30);
  return Math.exp(-t * 9) * Math.sin(TAU * pitch * t);
};

export function composeMusic(style: Style, seconds: number, seed = 1): [Float32Array, Float32Array] {
  const a = ARRANGEMENTS[style];
  const length = Math.ceil(seconds * SAMPLE_RATE);
  const out: [Float32Array, Float32Array] = [new Float32Array(length), new Float32Array(length)];
  const beat = 60 / a.bpm;
  const chordSeconds = a.chordBeats * beat;
  const noise = random(seed);

  for (let c = 0, start = 0; start < seconds; c++, start += chordSeconds) {
    const chord = CHORDS[c % CHORDS.length];
    const hold = chordSeconds + 1.2;
    chord.notes.forEach((note, i) => addNote(out, start, hold, pad(frequency(note), hold), a.pad / 3, (i - 1) * 0.5));

    for (let b = 0; b < a.chordBeats; b++) {
      const at = start + b * beat;
      const bar = Math.floor(at / (beat * 4));
      if (a.bass > 0 && (b % 2 === 0 || style === "upbeat")) {
        addNote(out, at, beat * 1.5, bassNote(frequency(chord.bass)), a.bass);
      }
      for (let k = 0; k < a.arpeggioRate; k++) {
        const step = b * a.arpeggioRate + k;
        const note = chord.notes[step % 3] + 12 + (Math.floor(step / 3) % 2 === 1 ? 12 : 0);
        addNote(out, at + (k * beat) / a.arpeggioRate, 1.2, pluck(frequency(note)), a.arpeggio, step % 2 === 0 ? -0.4 : 0.4);
      }
      if (bar >= a.drumsFrom) {
        if (a.kick > 0 && (style === "upbeat" || b % 2 === 0)) addNote(out, at, 0.5, kick, a.kick);
        if (a.hat > 0) {
          addNote(out, at + beat / 2, 0.06, (t) => (noise() * 2 - 1) * Math.exp(-t * 70), a.hat, 0.2);
        }
      }
    }
  }

  // Gentle fades, then the loudest peak brought to a fixed level.
  const fadeIn = Math.min(length, Math.floor(0.6 * SAMPLE_RATE));
  const fadeOut = Math.min(length, Math.floor(2 * SAMPLE_RATE));
  let peak = 0;
  for (let i = 0; i < length; i++) {
    let gain = 1;
    if (i < fadeIn) gain = i / fadeIn;
    if (i > length - fadeOut) gain = Math.min(gain, (length - i) / fadeOut);
    out[0][i] *= gain;
    out[1][i] *= gain;
    peak = Math.max(peak, Math.abs(out[0][i]), Math.abs(out[1][i]));
  }
  if (peak > 0) {
    const scale = 0.8 / peak;
    for (let i = 0; i < length; i++) {
      out[0][i] *= scale;
      out[1][i] *= scale;
    }
  }
  return out;
}

/** 16-bit stereo PCM WAV. */
export function encodeWav([left, right]: [Float32Array, Float32Array]): Buffer {
  const frames = left.length;
  const data = frames * 4;
  const buffer = Buffer.alloc(44 + data);
  buffer.write("RIFF", 0, "ascii");
  buffer.writeUInt32LE(36 + data, 4);
  buffer.write("WAVE", 8, "ascii");
  buffer.write("fmt ", 12, "ascii");
  buffer.writeUInt32LE(16, 16);
  buffer.writeUInt16LE(1, 20);
  buffer.writeUInt16LE(2, 22);
  buffer.writeUInt32LE(SAMPLE_RATE, 24);
  buffer.writeUInt32LE(SAMPLE_RATE * 4, 28);
  buffer.writeUInt16LE(4, 32);
  buffer.writeUInt16LE(16, 34);
  buffer.write("data", 36, "ascii");
  buffer.writeUInt32LE(data, 40);
  for (let i = 0; i < frames; i++) {
    buffer.writeInt16LE(Math.round(Math.max(-1, Math.min(1, left[i])) * 32767), 44 + i * 4);
    buffer.writeInt16LE(Math.round(Math.max(-1, Math.min(1, right[i])) * 32767), 46 + i * 4);
  }
  return buffer;
}
