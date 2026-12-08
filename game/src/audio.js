// Gol Kilat — sound. Every sound is synthesised with WebAudio: no audio
// files, no downloads, nothing to license. The context is created on the
// first user gesture (browsers block audio before that), and M mutes the
// master gain. Each sound is one small function with its own envelope, so a
// whistle never sounds like a kick.
export function createAudio() {
  return {
    ctx: null,
    master: null,
    muted: false,
    ensure() {
      if (this.ctx) {
        if (this.ctx.state === 'suspended') void this.ctx.resume();
        return true;
      }
      try {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return false;
        this.ctx = new AC();
        this.master = this.ctx.createGain();
        this.master.gain.value = this.muted ? 0 : 0.5;
        this.master.connect(this.ctx.destination);
      } catch {
        return false;
      }
      return true;
    },
    setMuted(muted) {
      this.muted = muted;
      if (this.master) this.master.gain.value = muted ? 0 : 0.5;
    },
  };
}

function tone(audio, { type, from, to, seconds, gain, when = 0 }) {
  if (!audio.ctx || !audio.master) return;
  const t0 = audio.ctx.currentTime + when;
  const osc = audio.ctx.createOscillator();
  const g = audio.ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(from, t0);
  if (to !== undefined) osc.frequency.exponentialRampToValueAtTime(Math.max(1, to), t0 + seconds);
  g.gain.setValueAtTime(0, t0);
  g.gain.linearRampToValueAtTime(gain, t0 + 0.008);
  g.gain.exponentialRampToValueAtTime(0.001, t0 + seconds);
  osc.connect(g);
  g.connect(audio.master);
  osc.start(t0);
  osc.stop(t0 + seconds + 0.05);
}

function noise(audio, { seconds, gain, freq, type = 'bandpass', when = 0 }) {
  if (!audio.ctx || !audio.master) return;
  const t0 = audio.ctx.currentTime + when;
  const len = Math.max(1, Math.floor(audio.ctx.sampleRate * seconds));
  const buffer = audio.ctx.createBuffer(1, len, audio.ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < len; i += 1) data[i] = Math.random() * 2 - 1;
  const src = audio.ctx.createBufferSource();
  src.buffer = buffer;
  const filter = audio.ctx.createBiquadFilter();
  filter.type = type;
  filter.frequency.value = freq;
  const g = audio.ctx.createGain();
  g.gain.setValueAtTime(0, t0);
  g.gain.linearRampToValueAtTime(gain, t0 + 0.06);
  g.gain.exponentialRampToValueAtTime(0.001, t0 + seconds);
  src.connect(filter);
  filter.connect(g);
  g.connect(audio.master);
  src.start(t0);
  src.stop(t0 + seconds + 0.05);
}

// A kick: a low thump that drops in pitch.
export function playKick(audio, hard) {
  if (!audio.ensure()) return;
  tone(audio, { type: 'sine', from: hard ? 150 : 120, to: 46, seconds: 0.14, gain: hard ? 0.9 : 0.6 });
  noise(audio, { seconds: 0.06, gain: 0.25, freq: 900, type: 'lowpass' });
}

// The woodwork: a bright metallic ping.
export function playPost(audio) {
  if (!audio.ensure()) return;
  tone(audio, { type: 'triangle', from: 1180, seconds: 0.5, gain: 0.35 });
  tone(audio, { type: 'sine', from: 1760, seconds: 0.35, gain: 0.18 });
}

// The referee's whistle: two sharp blasts for a goal or full time, one for
// kick-off. A square wave with a fast wobble reads as a whistle.
export function playWhistle(audio, blasts) {
  if (!audio.ensure()) return;
  for (let i = 0; i < blasts; i += 1) {
    const when = i * 0.34;
    tone(audio, { type: 'square', from: 2150, to: 2350, seconds: 0.28, gain: 0.16, when });
    tone(audio, { type: 'square', from: 2280, to: 2080, seconds: 0.28, gain: 0.1, when });
  }
}

// The goal horn: a stadium chord that swells and holds.
export function playHorn(audio) {
  if (!audio.ensure()) return;
  for (const freq of [220, 277, 330]) {
    tone(audio, { type: 'sawtooth', from: freq, seconds: 0.9, gain: 0.12 });
  }
  tone(audio, { type: 'sawtooth', from: 110, seconds: 0.9, gain: 0.14 });
}

// The crowd: filtered noise that swells on a goal and settles again.
export function playCheer(audio, big) {
  if (!audio.ensure()) return;
  noise(audio, { seconds: big ? 2.2 : 1.1, gain: big ? 0.5 : 0.28, freq: 750 });
}

// A UI click for menu movement.
export function playClick(audio) {
  if (!audio.ensure()) return;
  tone(audio, { type: 'square', from: 660, to: 520, seconds: 0.06, gain: 0.12 });
}

// A soft bounce when the ball hits a player hard.
export function playBounce(audio) {
  if (!audio.ensure()) return;
  tone(audio, { type: 'sine', from: 200, to: 90, seconds: 0.07, gain: 0.18 });
}
