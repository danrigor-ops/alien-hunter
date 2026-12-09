import { Game } from '../state/game';

/**
 * Synthesized placeholder sound effects (no audio files needed).
 * Each name is a hook: swap the body of `play` for real samples later.
 */
export type SfxName =
  | 'ui' | 'uiBack' | 'slash' | 'hit' | 'hitPart' | 'break' | 'hurt' | 'dodge' | 'roar'
  | 'pulse' | 'win' | 'fail' | 'craft' | 'heal' | 'inspect' | 'telegraph' | 'denied';

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let noiseBuf: AudioBuffer | null = null;

function ac(): AudioContext | null {
  if (!ctx) {
    try {
      ctx = new (window.AudioContext || (window as any).webkitAudioContext)();
      master = ctx.createGain();
      master.connect(ctx.destination);
      noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const d = noiseBuf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    } catch {
      return null;
    }
  }
  if (ctx.state === 'suspended') ctx.resume().catch(() => {});
  master!.gain.value = (Game.options.volume / 10) * 0.35;
  return ctx;
}

function tone(type: OscillatorType, f0: number, f1: number, dur: number, vol = 0.5, delay = 0) {
  const c = ac(); if (!c || !master) return;
  const t = c.currentTime + delay;
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = type;
  o.frequency.setValueAtTime(f0, t);
  o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.connect(g).connect(master);
  o.start(t); o.stop(t + dur + 0.02);
}

function noise(dur: number, vol = 0.4, freq = 1200, q = 1, delay = 0) {
  const c = ac(); if (!c || !master || !noiseBuf) return;
  const t = c.currentTime + delay;
  const src = c.createBufferSource();
  src.buffer = noiseBuf;
  const f = c.createBiquadFilter();
  f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = q;
  const g = c.createGain();
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  src.connect(f).connect(g).connect(master);
  src.start(t, Math.random() * 0.5); src.stop(t + dur + 0.02);
}

export function unlockAudio(): void {
  ac();
}

/** Shared audio graph for the music player. */
export function audioOut(): { ctx: AudioContext; dest: GainNode; noise: AudioBuffer } | null {
  const c = ac();
  return c && master && noiseBuf ? { ctx: c, dest: master, noise: noiseBuf } : null;
}

export function play(name: SfxName): void {
  if (Game.options.volume <= 0) return;
  switch (name) {
    case 'ui': tone('square', 880, 1320, 0.06, 0.15); break;
    case 'uiBack': tone('square', 660, 440, 0.07, 0.15); break;
    case 'denied': tone('square', 160, 120, 0.15, 0.2); break;
    case 'slash': noise(0.09, 0.35, 3200, 0.8); break;
    case 'hit': noise(0.08, 0.5, 900, 1.2); tone('square', 220, 90, 0.08, 0.2); break;
    case 'hitPart': noise(0.1, 0.5, 1800, 2); tone('triangle', 660, 330, 0.1, 0.3); break;
    case 'break': noise(0.4, 0.7, 600, 0.6); tone('sawtooth', 300, 60, 0.4, 0.35); tone('square', 990, 1480, 0.15, 0.2, 0.05); break;
    case 'hurt': tone('sawtooth', 300, 80, 0.2, 0.35); noise(0.12, 0.3, 500); break;
    case 'dodge': noise(0.12, 0.25, 2400, 0.5); break;
    case 'roar': tone('sawtooth', 110, 55, 0.9, 0.4); noise(0.8, 0.35, 300, 0.7); tone('square', 220, 140, 0.7, 0.12, 0.1); break;
    case 'pulse': tone('sine', 180, 900, 0.4, 0.4); break;
    case 'telegraph': tone('square', 1200, 1200, 0.05, 0.1); break;
    case 'win': [523, 659, 784, 1046].forEach((f, i) => tone('square', f, f, 0.16, 0.2, i * 0.12)); break;
    case 'fail': [392, 330, 262, 196].forEach((f, i) => tone('triangle', f, f * 0.98, 0.25, 0.25, i * 0.18)); break;
    case 'craft': tone('square', 440, 880, 0.12, 0.2); noise(0.2, 0.3, 4000, 3, 0.05); tone('square', 1320, 1320, 0.2, 0.15, 0.15); break;
    case 'heal': tone('sine', 440, 880, 0.3, 0.3); break;
    case 'inspect': tone('triangle', 520, 1040, 0.18, 0.25); tone('triangle', 780, 1560, 0.18, 0.15, 0.1); break;
  }
}
