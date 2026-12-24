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
  playTone(392, 0.09, 0.045, 0, 'triangle');
}

export function playPlacementSound(muted: boolean, score: number) {
  if (muted) return;
  if (score >= 930) {
    // Sparkling major triad chime
    playTone(523.25, 0.28, 0.075, 0);
    playTone(659.25, 0.3, 0.07, 0.06);
    playTone(783.99, 0.38, 0.075, 0.12);
    playTone(1046.5, 0.45, 0.06, 0.19);
  } else if (score >= 700) {
    playTone(493.88, 0.26, 0.07, 0);
    playTone(659.25, 0.34, 0.07, 0.08);
  } else if (score >= 420) {
    playTone(440, 0.24, 0.065, 0);
    playTone(523.25, 0.26, 0.055, 0.09);
  } else {
    playTone(293.66, 0.24, 0.065, 0, 'triangle');
    playTone(246.94, 0.32, 0.05, 0.08, 'triangle');
  }
}

export function playSlideHomeSound(muted: boolean) {
  if (muted) return;
  playTone(330, 0.22, 0.035, 0, 'sine');
  playTone(440, 0.24, 0.03, 0.09, 'sine');
}

export function playSummarySound(muted: boolean) {
  if (muted) return;
  const notes = [523.25, 659.25, 783.99, 987.77, 1046.5];
  notes.forEach((n, idx) => {
    playTone(n, 0.42, 0.06, idx * 0.085);
  });
}
