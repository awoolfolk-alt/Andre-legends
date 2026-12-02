// Original handheld-era-inspired Forest melodies, synthesized with Web Audio.
// Each 32-step phrase uses a square-wave lead, triangle bass, and broken chords.

type OscName = OscillatorType;
type ForestThemeId =
  | "forest-of-origins"
  | "firefly-waltz"
  | "moonlit-roots"
  | "quiet-canopy"
  | "dawns-rest";
type Theme = {
  melody: (number | null)[];
  bass: (number | null)[];
  chords?: number[][];
  melodyWave: OscName;
  melodyVolume: number;
  stepMs: number;
};

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let timer: ReturnType<typeof setInterval> | null = null;
let step = 0;
let currentTheme: ForestThemeId | null = null;

const THEMES: Record<ForestThemeId, Theme> = {
  "forest-of-origins": {
    melody: [
      392.0, 493.88, 587.33, 493.88, 440.0, 392.0, 329.63, null,
      392.0, 440.0, 493.88, 587.33, null, 493.88, 440.0, null,
      329.63, 392.0, 440.0, 493.88, 587.33, 493.88, 440.0, 392.0,
      440.0, 493.88, 587.33, 659.25, 587.33, 493.88, 440.0, 392.0,
    ],
    bass: [
      98.0, null, null, null, null, null, null, null,
      146.83, null, null, null, null, null, null, null,
      164.81, null, null, null, null, null, null, null,
      130.81, null, null, null, null, null, null, null,
    ],
    chords: [
      [98.0, 146.83, 196.0, 246.94],
      [146.83, 220.0, 293.66, 369.99],
      [164.81, 246.94, 329.63, 392.0],
      [130.81, 196.0, 261.63, 329.63],
    ],
    melodyWave: "square",
    melodyVolume: 0.13,
    stepMs: 320,
  },
  "firefly-waltz": {
    melody: [
      587.33, null, 659.25, 739.99, null, 880.0, 739.99, null,
      659.25, null, 587.33, 440.0, null, 523.25, 587.33, null,
      739.99, null, 880.0, 987.77, null, 880.0, 739.99, null,
      659.25, null, 587.33, 523.25, null, 440.0, 523.25, null,
    ],
    bass: [
      146.83, null, null, null, null, null, null, null,
      220.0, null, null, null, null, null, null, null,
      185.0, null, null, null, null, null, null, null,
      220.0, null, null, null, null, null, null, null,
    ],
    melodyWave: "square",
    melodyVolume: 0.18,
    stepMs: 260,
  },
  "moonlit-roots": {
    melody: [
      587.33, null, 659.25, 587.33, null, 523.25, null, 440.0,
      null, 523.25, 587.33, null, 440.0, null, 392.0, null,
      523.25, null, 587.33, 659.25, null, 587.33, null, 523.25,
      440.0, null, 523.25, null, 392.0, null, null, null,
    ],
    bass: [
      146.83, null, null, null, null, null, null, null,
      110.0, null, null, null, null, null, null, null,
      130.81, null, null, null, null, null, null, null,
      98.0, null, null, null, null, null, null, null,
    ],
    chords: [
      [146.83, 220.0, 293.66, 369.99],
      [110.0, 164.81, 220.0, 261.63],
      [130.81, 196.0, 261.63, 329.63],
      [98.0, 146.83, 196.0, 246.94],
    ],
    melodyWave: "square",
    melodyVolume: 0.12,
    stepMs: 350,
  },
  "quiet-canopy": {
    melody: [
      392.0, null, 493.88, null, 587.33, 493.88, null, 440.0,
      null, 392.0, null, 329.63, null, 392.0, 440.0, null,
      392.0, null, 440.0, 493.88, null, 587.33, null, 493.88,
      440.0, null, 392.0, null, 329.63, null, null, null,
    ],
    bass: [
      98.0, null, null, null, null, null, null, null,
      146.83, null, null, null, null, null, null, null,
      164.81, null, null, null, null, null, null, null,
      130.81, null, null, null, null, null, null, null,
    ],
    chords: [
      [98.0, 146.83, 196.0, 246.94],
      [146.83, 220.0, 293.66, 369.99],
      [164.81, 246.94, 329.63, 392.0],
      [130.81, 196.0, 261.63, 329.63],
    ],
    melodyWave: "square",
    melodyVolume: 0.14,
    stepMs: 430,
  },
  "dawns-rest": {
    melody: [
      523.25, null, 587.33, null, 659.25, 587.33, null, 523.25,
      null, 440.0, null, 523.25, null, 587.33, null, null,
      659.25, null, 698.46, 659.25, null, 587.33, null, 523.25,
      587.33, null, 523.25, null, 440.0, null, null, null,
    ],
    bass: [
      130.81, null, null, null, null, null, null, null,
      110.0, null, null, null, null, null, null, null,
      174.61, null, null, null, null, null, null, null,
      146.83, null, null, null, null, null, null, null,
    ],
    chords: [
      [130.81, 196.0, 261.63, 329.63],
      [110.0, 164.81, 220.0, 261.63],
      [174.61, 261.63, 349.23, 440.0],
      [146.83, 220.0, 293.66, 349.23],
    ],
    melodyWave: "square",
    melodyVolume: 0.11,
    stepMs: 470,
  },
};

function audio(): AudioContext {
  if (!ctx) {
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = 0.5;
    master.connect(ctx.destination);
  }
  return ctx;
}

function note(freq: number, type: OscName, duration: number, volume: number) {
  if (!ctx || !master) return;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  const start = ctx.currentTime;
  osc.type = type;
  osc.frequency.value = freq;
  gain.gain.setValueAtTime(0, start);
  gain.gain.linearRampToValueAtTime(volume, start + 0.02);
  gain.gain.exponentialRampToValueAtTime(0.001, start + duration);
  osc.connect(gain);
  gain.connect(master);
  osc.start(start);
  osc.stop(start + duration);
}

export function startForestTheme(themeId: string) {
  if (!(themeId in THEMES)) throw new Error(`Unknown Forest of Origins theme: ${themeId}`);
  const theme = THEMES[themeId as ForestThemeId];
  const context = audio();
  if (context.state === "suspended") void context.resume();
  if (timer && currentTheme === themeId) return;
  if (timer) clearInterval(timer);
  currentTheme = themeId as ForestThemeId;
  step = 0;
  timer = setInterval(() => {
    const melody = theme.melody[step % theme.melody.length];
    const bass = theme.bass[step % theme.bass.length];
    if (theme.chords && step % 4 === 2) {
      const chord = theme.chords[Math.floor(step / 8) % theme.chords.length];
      const chordTone = chord[Math.floor(step / 4) % chord.length];
      note(chordTone, "square", (theme.stepMs / 1000) * 0.8, 0.035);
    }
    if (melody) note(melody, theme.melodyWave, (theme.stepMs / 1000) * 0.72, theme.melodyVolume);
    if (bass) note(bass, "triangle", (theme.stepMs / 1000) * 2.8, 0.13);
    step++;
  }, theme.stepMs);
}

export function stopForestTheme() {
  if (timer) clearInterval(timer);
  timer = null;
  currentTheme = null;
}

export function setForestThemeVolume(volume: number) {
  if (master) master.gain.value = Math.min(1, Math.max(0, volume));
}
