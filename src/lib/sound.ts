let sharedAudioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return null;
  if (!sharedAudioCtx) {
    sharedAudioCtx = new AudioCtx();
  }
  if (sharedAudioCtx.state === 'suspended') {
    sharedAudioCtx.resume().catch(() => {});
  }
  return sharedAudioCtx;
}

function playTone(freq: number, startTimeOffset: number, duration: number, type: OscillatorType = 'sine', gainValue: number = 0.18) {
  const ctx = getAudioContext();
  if (!ctx) return;

  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, ctx.currentTime + startTimeOffset);

  gain.gain.setValueAtTime(0.001, ctx.currentTime + startTimeOffset);
  gain.gain.exponentialRampToValueAtTime(gainValue, ctx.currentTime + startTimeOffset + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + startTimeOffset + duration);

  osc.connect(gain);
  gain.connect(ctx.destination);

  osc.start(ctx.currentTime + startTimeOffset);
  osc.stop(ctx.currentTime + startTimeOffset + duration + 0.02);
}

/** Krátké čisté pípnutí pro úspěšné +1 razítko (POS pokladna) */
export function playStampSuccessSound() {
  playTone(880, 0, 0.1, 'sine', 0.22);
  playTone(1318.5, 0.09, 0.16, 'sine', 0.22);
}

/** Fanfára při dosažení plné kartičky / uplatnění odměny */
export function playRewardReadySound() {
  playTone(523.25, 0, 0.11, 'triangle', 0.22);
  playTone(659.25, 0.1, 0.11, 'triangle', 0.22);
  playTone(783.99, 0.2, 0.11, 'triangle', 0.22);
  playTone(1046.5, 0.3, 0.28, 'triangle', 0.25);
}

/** Dvojité tlumené pípnutí při uložení razítka do offline fronty */
export function playOfflineQueuedSound() {
  playTone(587.33, 0, 0.1, 'sine', 0.16);
  playTone(587.33, 0.14, 0.12, 'sine', 0.16);
}

/** Chybový tón pro neplatný token nebo překročený limit */
export function playErrorBuzzSound() {
  playTone(220, 0, 0.14, 'sawtooth', 0.14);
  playTone(185, 0.14, 0.2, 'sawtooth', 0.14);
}
