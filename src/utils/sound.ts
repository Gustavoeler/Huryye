// Synthesized Web Audio FX, Dynamic Stadium Crowd & Tension Engine, and Mobile Haptics

let audioCtx: AudioContext | null = null;
let cachedNoiseBuffer: AudioBuffer | null = null;
let hapticsEnabled = true;
let audioUnlockAttached = false;

export function setHapticsEnabled(enabled: boolean) {
  hapticsEnabled = enabled;
}

export function getHapticsEnabled(): boolean {
  return hapticsEnabled;
}

export type HapticKind =
  | 'PASS'
  | 'SHOT'
  | 'FOUL'
  | 'PENALTY'
  | 'GOAL'
  | 'WOODWORK'
  | 'CARD';

export function triggerHaptic(kind: HapticKind) {
  if (!hapticsEnabled || typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') {
    return;
  }
  try {
    switch (kind) {
      case 'PASS':
        navigator.vibrate(12);
        break;
      case 'SHOT':
        navigator.vibrate(38);
        break;
      case 'WOODWORK':
        navigator.vibrate([32, 24, 48]);
        break;
      case 'FOUL':
        navigator.vibrate([45, 35, 70]);
        break;
      case 'CARD':
        navigator.vibrate([35, 30, 35]);
        break;
      case 'PENALTY':
        navigator.vibrate([26, 45, 65]);
        break;
      case 'GOAL':
        navigator.vibrate([65, 40, 95, 40, 130]);
        break;
    }
  } catch {
    // Ignore unsupported vibration environments
  }
}

export function unlockAudioContext() {
  const ctx = getCtx();
  if (ctx && ctx.state === 'suspended') {
    ctx.resume().catch(() => {});
  }
}

function attachAudioUnlockListeners() {
  if (audioUnlockAttached || typeof window === 'undefined') return;
  audioUnlockAttached = true;
  const resumeOnce = () => {
    if (audioCtx && audioCtx.state === 'suspended') {
      audioCtx.resume().catch(() => {});
    }
    if (!audioCtx) {
      getCtx();
    }
  };
  window.addEventListener('pointerdown', resumeOnce, { passive: true });
  window.addEventListener('keydown', resumeOnce, { passive: true });
}

function getCtx(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  attachAudioUnlockListeners();
  if (!audioCtx) {
    const AudioContextClass =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (AudioContextClass) {
      audioCtx = new AudioContextClass();
    }
  }
  if (audioCtx && audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

function getNoiseBuffer(ctx: AudioContext): AudioBuffer {
  if (cachedNoiseBuffer && cachedNoiseBuffer.sampleRate === ctx.sampleRate) {
    return cachedNoiseBuffer;
  }
  const length = Math.floor(ctx.sampleRate * 2.5);
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  let b0 = 0;
  let b1 = 0;
  let b2 = 0;
  for (let i = 0; i < length; i++) {
    const white = Math.random() * 2 - 1;
    // Soft pink-ish filtering for natural stadium crowd warmth
    b0 = 0.99765 * b0 + white * 0.099046;
    b1 = 0.963 * b1 + white * 0.2965164;
    b2 = 0.57 * b2 + white * 1.0526913;
    data[i] = Math.max(-1, Math.min(1, (b0 + b1 + b2 + white * 0.1848) * 0.14));
  }
  cachedNoiseBuffer = buffer;
  return buffer;
}

class StadiumAudioController {
  private running = false;
  private muted = false;
  private paused = false;
  private isPenaltySilence = false;
  private excitement = 0.25; // 0..1 based on score closeness, attacks
  private urgency = 0; // 0..1 based on minute & knockout drama
  private duckUntil = 0;

  private crowdSource: AudioBufferSourceNode | null = null;
  private crowdFilter: BiquadFilterNode | null = null;
  private crowdGain: GainNode | null = null;
  private pulseTimer: number | null = null;
  private duckTimer: number | null = null;
  private lastBeatTime = 0;

  public start(muted = false) {
    this.muted = muted;
    if (this.running) return;
    const ctx = getCtx();
    if (!ctx) return;
    try {
      const src = ctx.createBufferSource();
      src.buffer = getNoiseBuffer(ctx);
      src.loop = true;

      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(430, ctx.currentTime);
      filter.Q.setValueAtTime(0.7, ctx.currentTime);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, ctx.currentTime);

      src.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      src.start();

      this.crowdSource = src;
      this.crowdFilter = filter;
      this.crowdGain = gain;
      this.running = true;

      this.applyMix();

      this.pulseTimer = window.setInterval(() => {
        this.tickTensionPulse();
      }, 110);
    } catch {
      this.stop();
    }
  }

  public stop() {
    this.running = false;
    if (this.pulseTimer !== null) {
      window.clearInterval(this.pulseTimer);
      this.pulseTimer = null;
    }
    if (this.duckTimer !== null) {
      window.clearTimeout(this.duckTimer);
      this.duckTimer = null;
    }
    try {
      this.crowdSource?.stop();
      this.crowdSource?.disconnect();
      this.crowdFilter?.disconnect();
      this.crowdGain?.disconnect();
    } catch {
      // ignore cleanup errors
    }
    this.crowdSource = null;
    this.crowdFilter = null;
    this.crowdGain = null;
  }

  public setMuted(muted: boolean) {
    this.muted = muted;
    this.applyMix();
  }

  public duck(durationSec = 0.8) {
    this.duckUntil = performance.now() + durationSec * 1000;
    this.applyMix();
    if (this.duckTimer !== null) {
      window.clearTimeout(this.duckTimer);
    }
    this.duckTimer = window.setTimeout(() => {
      this.duckTimer = null;
      if (this.running) this.applyMix();
    }, durationSec * 1000 + 30);
  }

  public updateAtmosphere(opts: {
    excitement: number;
    urgency: number;
    isPenaltySilence: boolean;
    isPaused: boolean;
    muted: boolean;
  }) {
    this.excitement = Math.max(0, Math.min(1, opts.excitement));
    this.urgency = Math.max(0, Math.min(1, opts.urgency));
    this.isPenaltySilence = opts.isPenaltySilence;
    this.paused = opts.isPaused;
    this.muted = opts.muted;
    this.applyMix();
  }

  private applyMix() {
    if (!this.running || !this.crowdGain || !this.crowdFilter) return;
    const ctx = getCtx();
    if (!ctx) return;

    const isDucked = performance.now() < this.duckUntil;
    let targetVol = 0.014 + this.excitement * 0.032 + this.urgency * 0.028;
    if (this.muted || this.paused) targetVol = 0.0001;
    else if (this.isPenaltySilence) targetVol = 0.0018;
    else if (isDucked) targetVol = 0.003;

    const targetFreq = this.isPenaltySilence
      ? 260
      : 380 + this.excitement * 320 + this.urgency * 240;

    try {
      const now = ctx.currentTime;
      this.crowdGain.gain.cancelScheduledValues(now);
      this.crowdGain.gain.setTargetAtTime(targetVol, now, 0.14);
      this.crowdFilter.frequency.setTargetAtTime(targetFreq, now, 0.18);
    } catch {
      // ignore
    }
  }

  private tickTensionPulse() {
    if (!this.running || this.muted || this.paused || this.isPenaltySilence) return;
    if (this.urgency < 0.25) return;
    const ctx = getCtx();
    if (!ctx) return;

    // Accelerates from ~92 BPM at 0.25 urgency up to ~140 BPM at 1.0 urgency
    const bpm = 92 + (this.urgency - 0.25) * 64;
    const beatMs = (60 / bpm) * 1000;
    const nowMs = performance.now();
    if (nowMs - this.lastBeatTime < beatMs) return;
    this.lastBeatTime = nowMs;

    try {
      const t = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(78 + this.urgency * 14, t);
      osc.frequency.exponentialRampToValueAtTime(42, t + 0.11);
      const vol = 0.022 + this.urgency * 0.038;
      gain.gain.setValueAtTime(vol, t);
      gain.gain.exponentialRampToValueAtTime(0.0008, t + 0.12);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.13);
    } catch {
      // ignore
    }
  }
}

export const stadiumAudio = new StadiumAudioController();

export function playButtonClickFx(muted = false) {
  if (muted) return;
  const ctx = getCtx();
  if (!ctx) return;
  try {
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(340, now);
    osc.frequency.exponentialRampToValueAtTime(118, now + 0.075);
    gain.gain.setValueAtTime(0.09, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.075);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.085);
  } catch {
    // ignore audio errors
  }
}

export function playPassFx(muted = false) {
  if (muted) return;
  const ctx = getCtx();
  if (!ctx) return;
  try {
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(220, now);
    osc.frequency.exponentialRampToValueAtTime(84, now + 0.055);
    gain.gain.setValueAtTime(0.085, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.065);
  } catch {
    // ignore
  }
}

export function playShotImpactFx(power01 = 0.75, muted = false) {
  if (muted) return;
  const ctx = getCtx();
  if (!ctx) return;
  const p = Math.max(0.25, Math.min(1.2, power01));
  try {
    const now = ctx.currentTime;
    // Deep dry leather punch ("som seco da bola")
    const thump = ctx.createOscillator();
    const thumpGain = ctx.createGain();
    thump.type = 'sine';
    thump.frequency.setValueAtTime(175 + p * 60, now);
    thump.frequency.exponentialRampToValueAtTime(44, now + 0.13);
    thumpGain.gain.setValueAtTime(0.18 + p * 0.08, now);
    thumpGain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    thump.connect(thumpGain);
    thumpGain.connect(ctx.destination);
    thump.start(now);
    thump.stop(now + 0.15);

    // Crisp transient slap
    const noise = ctx.createBufferSource();
    noise.buffer = getNoiseBuffer(ctx);
    const filter = ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.setValueAtTime(900, now);
    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.12 * p, now);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.045);
    noise.connect(filter);
    filter.connect(nGain);
    nGain.connect(ctx.destination);
    noise.start(now);
    noise.stop(now + 0.05);
  } catch {
    // ignore
  }
}

export function playFoulClashFx(muted = false) {
  if (muted) return;
  const ctx = getCtx();
  if (!ctx) return;
  try {
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(135, now);
    osc.frequency.exponentialRampToValueAtTime(42, now + 0.14);
    gain.gain.setValueAtTime(0.15, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.16);
  } catch {
    // ignore
  }
}

export function playWhistleCutFx(muted = false) {
  stadiumAudio.duck(0.95);
  playWhistleFx(muted);
}

export function playWhistleFx(muted = false) {
  if (muted) return;
  const ctx = getCtx();
  if (!ctx) return;
  try {
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    const gain = ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(2650, now);
    lfo.frequency.setValueAtTime(36, now);
    lfoGain.gain.setValueAtTime(115, now);

    lfo.connect(lfoGain);
    lfoGain.connect(osc.frequency);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.09, now + 0.025);
    gain.gain.setValueAtTime(0.09, now + 0.25);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.36);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    lfo.start(now);
    osc.stop(now + 0.37);
    lfo.stop(now + 0.37);
  } catch {
    // ignore
  }
}

export function playCardWhistleFx(isRed = false, muted = false) {
  stadiumAudio.duck(0.85);
  if (muted) return;
  const ctx = getCtx();
  if (!ctx) return;
  try {
    const chirps = isRed ? [0, 0.14, 0.28] : [0, 0.16];
    chirps.forEach((offset) => {
      const now = ctx.currentTime + offset;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(isRed ? 2950 : 2720, now);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.085, now + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.12);
    });
  } catch {
    // ignore
  }
}

export function playCrowdBooFx(muted = false) {
  if (muted) return;
  const ctx = getCtx();
  if (!ctx) return;
  try {
    const now = ctx.currentTime;
    const dur = 1.4;
    const source = ctx.createBufferSource();
    source.buffer = getNoiseBuffer(ctx);

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.setValueAtTime(1.6, now);
    filter.frequency.setValueAtTime(320, now);
    filter.frequency.linearRampToValueAtTime(215, now + dur);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.14, now + 0.2);
    gain.gain.setValueAtTime(0.12, now + dur * 0.6);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);

    source.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    source.start(now);
    source.stop(now + dur + 0.05);
  } catch {
    // ignore
  }
}

export function playHeartbeatFx(urgency01 = 0.6, muted = false) {
  if (muted) return;
  const ctx = getCtx();
  if (!ctx) return;
  const vol = 0.12 + Math.max(0, Math.min(1, urgency01)) * 0.08;
  try {
    [0, 0.19].forEach((offset, idx) => {
      const t = ctx.currentTime + offset;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(idx === 0 ? 64 : 54, t);
      osc.frequency.exponentialRampToValueAtTime(34, t + 0.14);
      gain.gain.setValueAtTime(idx === 0 ? vol : vol * 0.72, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.15);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.16);
    });
  } catch {
    // ignore
  }
}

export function playCrowdRoarFx(intensity: 1 | 2 = 2, muted = false) {
  if (muted) return;
  const ctx = getCtx();
  if (!ctx) return;
  try {
    const now = ctx.currentTime;
    const dur = intensity === 2 ? 1.9 : 0.9;
    const source = ctx.createBufferSource();
    source.buffer = getNoiseBuffer(ctx);

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.setValueAtTime(0.85, now);
    filter.frequency.setValueAtTime(380, now);
    filter.frequency.exponentialRampToValueAtTime(intensity === 2 ? 1100 : 760, now + dur * 0.3);
    filter.frequency.exponentialRampToValueAtTime(420, now + dur);

    const gain = ctx.createGain();
    const peak = intensity === 2 ? 0.2 : 0.1;
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(peak, now + 0.14);
    gain.gain.setValueAtTime(peak * 0.85, now + dur * 0.55);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);

    source.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    source.start(now);
    source.stop(now + dur + 0.05);
  } catch {
    // ignore
  }
}

export function playGoalFx(muted = false) {
  if (muted) return;
  const ctx = getCtx();
  if (!ctx) return;
  try {
    playCrowdRoarFx(2, muted);
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const t = ctx.currentTime + idx * 0.075;
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.11, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.38);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.4);
    });
  } catch {
    // ignore
  }
}

export function playWoodworkFx(muted = false) {
  if (muted) return;
  const ctx = getCtx();
  if (!ctx) return;
  try {
    const now = ctx.currentTime;
    const partials = [890, 1460, 2290];
    partials.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = i === 0 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(freq, now);
      gain.gain.setValueAtTime(0.11 / (i + 1), now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.42);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.44);
    });
    playCrowdRoarFx(1, muted);
  } catch {
    // ignore
  }
}

export function playSaveFx(muted = false) {
  if (muted) return;
  const ctx = getCtx();
  if (!ctx) return;
  try {
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(195, now);
    osc.frequency.exponentialRampToValueAtTime(60, now + 0.12);
    gain.gain.setValueAtTime(0.15, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.14);
    playCrowdRoarFx(1, muted);
  } catch {
    // ignore
  }
}

export function playBidFx(muted = false) {
  if (muted) return;
  const ctx = getCtx();
  if (!ctx) return;
  try {
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(620, t);
    osc.frequency.exponentialRampToValueAtTime(880, t + 0.09);
    gain.gain.setValueAtTime(0.08, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.13);
  } catch {
    // ignore
  }
}

export function playGavelFx(muted = false) {
  if (muted) return;
  const ctx = getCtx();
  if (!ctx) return;
  try {
    [0, 0.12].forEach((offset, idx) => {
      const t = ctx.currentTime + offset;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(idx === 0 ? 220 : 185, t);
      osc.frequency.exponentialRampToValueAtTime(75, t + 0.09);
      gain.gain.setValueAtTime(0.15, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.1);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.11);
    });
  } catch {
    // ignore
  }
}

export function playRewardChimeFx(muted = false) {
  if (muted) return;
  const ctx = getCtx();
  if (!ctx) return;
  try {
    const notes = [587.33, 739.99, 880, 1174.66];
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const t = ctx.currentTime + idx * 0.065;
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.09, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.28);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.3);
    });
  } catch {
    // ignore
  }
}

export function playOffsideFlagFx(muted = false) {
  stadiumAudio.duck(0.65);
  if (muted) return;
  const ctx = getCtx();
  if (!ctx) return;
  try {
    // Crisp double-chirp offside whistle
    [0, 0.13].forEach((offset, idx) => {
      const t = ctx.currentTime + offset;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(idx === 0 ? 2580 : 2820, t);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.08, t + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, t + (idx === 0 ? 0.09 : 0.17));
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.18);
    });
  } catch {
    // ignore
  }
}

export function playShoutWhistleFx(muted = false) {
  if (muted) return;
  const ctx = getCtx();
  if (!ctx) return;
  try {
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(520, t);
    osc.frequency.exponentialRampToValueAtTime(980, t + 0.12);
    gain.gain.setValueAtTime(0.1, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.18);
    playCrowdRoarFx(1, muted);
  } catch {
    // ignore
  }
}

export function playDrawDrumrollFx(muted = false) {
  if (muted) return;
  const ctx = getCtx();
  if (!ctx) return;
  try {
    // Rapid rolling sphere clicks + rising broadcast snare shimmer
    const hits = 7;
    for (let i = 0; i < hits; i++) {
      const t = ctx.currentTime + i * 0.085;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(160 + i * 18, t);
      osc.frequency.exponentialRampToValueAtTime(95, t + 0.055);
      gain.gain.setValueAtTime(0.055 + i * 0.006, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.06);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.065);
    }
  } catch {
    // ignore
  }
}

export function playDrawBallOpenFx(muted = false) {
  if (muted) return;
  const ctx = getCtx();
  if (!ctx) return;
  try {
    const t = ctx.currentTime;
    // Crisp capsule crack + bright metallic reveal
    const crack = ctx.createOscillator();
    const crackGain = ctx.createGain();
    crack.type = 'sine';
    crack.frequency.setValueAtTime(980, t);
    crack.frequency.exponentialRampToValueAtTime(420, t + 0.09);
    crackGain.gain.setValueAtTime(0.11, t);
    crackGain.gain.exponentialRampToValueAtTime(0.001, t + 0.1);
    crack.connect(crackGain);
    crackGain.connect(ctx.destination);
    crack.start(t);
    crack.stop(t + 0.11);

    [523.25, 783.99, 1046.5].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const noteTime = t + 0.04 + idx * 0.045;
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, noteTime);
      gain.gain.setValueAtTime(0.075, noteTime);
      gain.gain.exponentialRampToValueAtTime(0.001, noteTime + 0.25);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(noteTime);
      osc.stop(noteTime + 0.27);
    });
  } catch {
    // ignore
  }
}

export function playDrawMatchLockFx(muted = false) {
  if (muted) return;
  const ctx = getCtx();
  if (!ctx) return;
  try {
    const t = ctx.currentTime;
    [392.0, 523.25, 659.25].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const start = t + idx * 0.055;
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.085, start);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.34);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.36);
    });
  } catch {
    // ignore
  }
}

export function playDrawCountdownTickFx(isGo = false, muted = false) {
  if (muted) return;
  const ctx = getCtx();
  if (!ctx) return;
  try {
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = isGo ? 'triangle' : 'sine';
    osc.frequency.setValueAtTime(isGo ? 880 : 520, t);
    if (isGo) {
      osc.frequency.exponentialRampToValueAtTime(1174.66, t + 0.14);
    }
    gain.gain.setValueAtTime(isGo ? 0.12 : 0.085, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + (isGo ? 0.28 : 0.12));
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t);
    osc.stop(t + (isGo ? 0.3 : 0.14));
  } catch {
    // ignore
  }
}


