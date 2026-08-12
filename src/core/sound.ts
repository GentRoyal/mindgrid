/**
 * Synthesised audio — no files, so it costs nothing offline and adds no bytes.
 *
 * Safari rules this respects:
 *  - The AudioContext is not constructed until the user has actually touched
 *    the page, so nothing can ever autoplay.
 *  - It is resumed on every gesture, because iOS suspends it on backgrounding.
 *  - Sound and music both default to OFF and are checked at every call site.
 */
import { getSettings } from './settings';

export type Cue = 'tap' | 'place' | 'error' | 'win' | 'lose' | 'toggle';

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let gestureSeen = false;

let musicNodes: { osc: OscillatorNode[]; gain: GainNode; lfo: OscillatorNode } | null = null;

function ensureContext(): AudioContext | null {
  if (!gestureSeen) return null;
  if (ctx) {
    if (ctx.state === 'suspended') void ctx.resume();
    return ctx;
  }
  const Ctor = window.AudioContext ?? (window as any).webkitAudioContext;
  if (!Ctor) return null;
  try {
    ctx = new Ctor();
    master = ctx.createGain();
    master.gain.value = 0.5;
    master.connect(ctx.destination);
    return ctx;
  } catch {
    return null;
  }
}

/** Called once from a real user gesture; enables — but does not start — audio. */
export function markUserGesture() {
  gestureSeen = true;
  if (ctx?.state === 'suspended') void ctx.resume();
}

const CUES: Record<Cue, { freq: number[]; dur: number; type: OscillatorType; gain: number }> = {
  tap:    { freq: [520],            dur: 0.045, type: 'sine',     gain: 0.16 },
  toggle: { freq: [400, 620],       dur: 0.07,  type: 'sine',     gain: 0.16 },
  place:  { freq: [660, 880],       dur: 0.08,  type: 'triangle', gain: 0.2 },
  error:  { freq: [200, 150],       dur: 0.16,  type: 'sawtooth', gain: 0.14 },
  win:    { freq: [523, 659, 784, 1047], dur: 0.11, type: 'triangle', gain: 0.22 },
  lose:   { freq: [330, 262, 196],  dur: 0.15,  type: 'triangle', gain: 0.18 },
};

export function playCue(cue: Cue) {
  if (!getSettings().sound) return;
  const ac = ensureContext();
  if (!ac || !master) return;

  const spec = CUES[cue];
  const now = ac.currentTime;

  spec.freq.forEach((f, i) => {
    const t0 = now + i * spec.dur * 0.8;
    const osc = ac.createOscillator();
    const g = ac.createGain();
    osc.type = spec.type;
    osc.frequency.setValueAtTime(f, t0);
    // Short exponential decay reads as a "click" rather than a beep.
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(spec.gain, t0 + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + spec.dur);
    osc.connect(g);
    g.connect(master!);
    osc.start(t0);
    osc.stop(t0 + spec.dur + 0.02);
  });
}

/* ── ambient music ───────────────────────────────────────────── */

function startMusic() {
  const ac = ensureContext();
  if (!ac || !master || musicNodes) return;

  const gain = ac.createGain();
  gain.gain.setValueAtTime(0.0001, ac.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.045, ac.currentTime + 2);
  gain.connect(master);

  // Two slightly detuned voices a fifth apart make a calm, non-melodic pad.
  const osc = [146.83, 220, 293.66].map((f, i) => {
    const o = ac.createOscillator();
    o.type = i === 2 ? 'triangle' : 'sine';
    o.frequency.value = f;
    o.detune.value = i * 4 - 4;
    o.connect(gain);
    o.start();
    return o;
  });

  // Slow tremolo so the pad breathes instead of sitting flat.
  const lfo = ac.createOscillator();
  const lfoGain = ac.createGain();
  lfo.frequency.value = 0.07;
  lfoGain.gain.value = 0.02;
  lfo.connect(lfoGain);
  lfoGain.connect(gain.gain);
  lfo.start();

  musicNodes = { osc, gain, lfo };
}

function stopMusic() {
  if (!musicNodes || !ctx) return;
  const { osc, gain, lfo } = musicNodes;
  const t = ctx.currentTime;
  gain.gain.cancelScheduledValues(t);
  gain.gain.setValueAtTime(Math.max(gain.gain.value, 0.0001), t);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.6);
  osc.forEach((o) => o.stop(t + 0.7));
  lfo.stop(t + 0.7);
  musicNodes = null;
}

/** Reconcile the music engine with the current setting. Safe to call anytime. */
export function syncMusic() {
  if (getSettings().music && gestureSeen) startMusic();
  else stopMusic();
}

export function initAudio() {
  const onGesture = () => {
    markUserGesture();
    syncMusic();
  };
  // `once` is not enough — iOS needs a resume after each backgrounding.
  document.addEventListener('pointerdown', onGesture, { passive: true });
  document.addEventListener('keydown', onGesture);

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) stopMusic();
    else syncMusic();
  });
}
