// Lightweight Web Audio API sound effects (soft pastel marimba / chime tones)
let audioCtx: AudioContext | null = null;

function getCtx(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (!audioCtx) {
    const AudioContextClass =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioContextClass) return null;
    audioCtx = new AudioContextClass();
  }
  if (audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

function playTone(
  freq: number,
  duration: number,
  volume = 0.08,
  delay = 0,
  type: OscillatorType = 'sine'
) {
  const ctx = getCtx();
  if (!ctx) return;

  const start = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();

  osc.type = type;
  osc.frequency.setValueAtTime(freq, start);

  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(volume, start + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);

  osc.connect(gain);
  gain.connect(ctx.destination);

  osc.start(start);
  osc.stop(start + duration + 0.02);
}

export function playPickupSound(muted: boolean) {
  if (muted) return;
  playTone(392, 0.09, 0.04, 0, 'triangle');
}

export function playPlacementSound(muted: boolean, score: number) {
  if (muted) return;
  if (score === 1000) {
    // Celebratory sparkling fanfare chord!
    playTone(523.25, 0.28, 0.085, 0);
    playTone(659.25, 0.3, 0.08, 0.055);
    playTone(783.99, 0.36, 0.085, 0.11);
    playTone(1046.5, 0.5, 0.08, 0.17);
    playTone(1318.5, 0.55, 0.06, 0.23, 'triangle');
  } else if (score >= 820) {
    playTone(523.25, 0.26, 0.07, 0);
    playTone(659.25, 0.3, 0.065, 0.065);
    playTone(783.99, 0.35, 0.06, 0.13);
  } else if (score >= 520) {
    playTone(440, 0.22, 0.06, 0);
    playTone(523.25, 0.24, 0.055, 0.08);
  } else {
    playTone(293.66, 0.22, 0.06, 0, 'triangle');
    playTone(246.94, 0.3, 0.045, 0.08, 'triangle');
  }
}

export function playTickSound(muted: boolean) {
  if (muted) return;
  playTone(880, 0.04, 0.022, 0, 'sine');
}

export function playSummarySound(muted: boolean) {
  if (muted) return;
  const notes = [523.25, 659.25, 783.99, 987.77, 1046.5];
  notes.forEach((n, idx) => {
    playTone(n, 0.42, 0.06, idx * 0.085);
  });
}
