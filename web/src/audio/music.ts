import { audioOut } from './sfx';
import { Game } from '../state/game';

/**
 * Tiny step-sequenced synth soundtrack (placeholder until real music exists).
 * Each track is 2 bars of 16th notes that loop; notes are semitones above A1 (55 Hz).
 */
export type TrackName = 'title' | 'hub' | 'hunt' | 'fight';

interface Track {
  bpm: number;
  bass: (number | null)[];
  lead: (number | null)[];
  pad: number[]; // chord roots per bar
  hat: boolean;
  kick: boolean;
}

const _ = null;
const TRACKS: Record<TrackName, Track> = {
  title: {
    bpm: 84, hat: false, kick: false, pad: [0, 8, 3, 10],
    bass: [0, _, _, _, _, _, 0, _, _, _, _, _, 12, _, _, _, 8, _, _, _, _, _, 8, _, _, _, _, _, 7, _, _, _],
    lead: [_, _, 24, _, 27, _, 31, _, _, _, 29, _, 27, _, _, _, _, _, 32, _, 31, _, 27, _, _, _, 24, _, 22, _, _, _],
  },
  hub: {
    bpm: 92, hat: true, kick: false, pad: [0, 5, 3, 7],
    bass: [0, _, 0, _, _, _, 0, _, 12, _, _, _, 0, _, 3, _, 5, _, 5, _, _, _, 5, _, 17, _, _, _, 5, _, 7, _],
    lead: [_, _, _, _, 24, _, _, _, _, _, 27, _, _, _, _, _, _, _, _, _, 29, _, _, _, 27, _, _, _, 24, _, _, _],
  },
  hunt: {
    bpm: 108, hat: true, kick: true, pad: [0, 0, 1, 0],
    bass: [0, _, _, 0, _, _, 0, _, _, _, 0, _, 1, _, _, _, 0, _, _, 0, _, _, 0, _, _, _, 0, _, 13, _, 12, _],
    lead: [_, _, _, _, _, _, _, _, 24, _, _, _, _, _, 25, _, _, _, _, _, _, _, _, _, 24, _, _, _, 19, _, _, _],
  },
  fight: {
    bpm: 140, hat: true, kick: true, pad: [0, 3, 1, 5],
    bass: [0, 0, 12, 0, 0, 12, 0, 0, 3, 3, 15, 3, 1, 1, 13, 1, 0, 0, 12, 0, 0, 12, 0, 0, 5, 5, 17, 5, 3, 3, 15, 1],
    lead: [24, _, 27, _, 31, _, 30, _, 27, _, 24, _, 25, _, _, _, 24, _, 27, _, 32, _, 31, _, 29, _, 27, _, 25, _, 24, _],
  },
};

const hz = (n: number) => 55 * Math.pow(2, n / 12);

let current: TrackName | null = null;
let timer: number | null = null;
let step = 0;
let nextTime = 0;
let bus: GainNode | null = null;

function voice(ctx: AudioContext, dest: AudioNode, type: OscillatorType, f: number, t: number, dur: number, vol: number, cutoff = 2400) {
  const o = ctx.createOscillator();
  const flt = ctx.createBiquadFilter();
  const g = ctx.createGain();
  o.type = type; o.frequency.value = f;
  flt.type = 'lowpass'; flt.frequency.value = cutoff;
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(flt).connect(g).connect(dest);
  o.start(t); o.stop(t + dur + 0.05);
}

function schedule() {
  const out = audioOut();
  if (!out || !current) return;
  const { ctx } = out;
  if (!bus) {
    bus = ctx.createGain();
    bus.connect(out.dest);
  }
  bus.gain.value = Game.options.volume > 0 ? 0.45 : 0;
  const tr = TRACKS[current];
  const sixteenth = 60 / tr.bpm / 4;
  if (nextTime < ctx.currentTime) nextTime = ctx.currentTime + 0.05;
  while (nextTime < ctx.currentTime + 0.2) {
    const i = step % 32;
    const b = tr.bass[i];
    if (b !== null) voice(ctx, bus, 'sawtooth', hz(b), nextTime, sixteenth * 1.6, 0.16, 700);
    const l = tr.lead[i];
    if (l !== null) voice(ctx, bus, 'square', hz(l), nextTime, sixteenth * 3, 0.05, 2600);
    if (i % 8 === 0) {
      const root = tr.pad[Math.floor(i / 8) % tr.pad.length] + 24;
      for (const iv of [0, 3, 7]) voice(ctx, bus, 'triangle', hz(root + iv), nextTime, sixteenth * 8, 0.035, 1800);
    }
    if (tr.kick && i % 4 === 0) {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.frequency.setValueAtTime(140, nextTime); o.frequency.exponentialRampToValueAtTime(40, nextTime + 0.12);
      g.gain.setValueAtTime(0.35, nextTime); g.gain.exponentialRampToValueAtTime(0.001, nextTime + 0.15);
      o.connect(g).connect(bus); o.start(nextTime); o.stop(nextTime + 0.2);
    }
    if (tr.hat && i % 2 === 1) {
      const src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
      src.buffer = out.noise; f.type = 'highpass'; f.frequency.value = 7000;
      g.gain.setValueAtTime(0.05, nextTime); g.gain.exponentialRampToValueAtTime(0.001, nextTime + 0.04);
      src.connect(f).connect(g).connect(bus); src.start(nextTime, Math.random() * 0.5); src.stop(nextTime + 0.05);
    }
    nextTime += sixteenth;
    step++;
  }
}

/** Switches the looping track; null stops the music. Safe to call repeatedly. */
export function playMusic(name: TrackName | null): void {
  if (name === current) return;
  current = name;
  step = 0;
  nextTime = 0;
  if (timer !== null) { clearInterval(timer); timer = null; }
  if (name) timer = window.setInterval(schedule, 50);
}
