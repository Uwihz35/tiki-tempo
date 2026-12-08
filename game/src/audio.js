// Sound, synthesized live with WebAudio — no audio files, no network.
// A short kick thump, a pass tick, a whistle and a crowd swell on goals.
// Audio starts only after the player's first gesture, so browsers allow it.

export function createAudio() {
  let ctx = null;
  let enabled = true;

  function ensure() {
    if (ctx) return ctx;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      ctx = AC ? new AC() : null;
    } catch {
      ctx = null;
    }
    return ctx;
  }

  function tone(freq, dur, type, gain, slideTo) {
    const ac = ensure();
    if (!ac || !enabled) return;
    try {
      const osc = ac.createOscillator();
      const g = ac.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, ac.currentTime);
      if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, ac.currentTime + dur);
      g.gain.setValueAtTime(gain, ac.currentTime);
      g.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + dur);
      osc.connect(g).connect(ac.destination);
      osc.start();
      osc.stop(ac.currentTime + dur);
    } catch {
      // Sound is garnish; a blocked context never breaks the game.
    }
  }

  function noise(dur, gain) {
    const ac = ensure();
    if (!ac || !enabled) return;
    try {
      const len = Math.floor(ac.sampleRate * dur);
      const buf = ac.createBuffer(1, len, ac.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
      const src = ac.createBufferSource();
      const g = ac.createGain();
      src.buffer = buf;
      g.gain.setValueAtTime(gain, ac.currentTime);
      g.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + dur);
      src.connect(g).connect(ac.destination);
      src.start();
    } catch {
      // See above.
    }
  }

  return {
    unlock() { ensure(); },
    toggle() { enabled = !enabled; return enabled; },
    kick() { tone(150, 0.09, 'sine', 0.25, 60); },
    pass() { tone(660, 0.06, 'triangle', 0.12, 880); },
    tackle() { noise(0.08, 0.15); },
    whistle(long) { tone(2350, long ? 0.7 : 0.25, 'square', 0.06); },
    goal() {
      noise(1.1, 0.22);
      tone(523, 0.5, 'triangle', 0.14, 784);
      tone(784, 0.6, 'triangle', 0.12, 1046);
    },
    full() { tone(392, 0.12, 'triangle', 0.14); tone(523, 0.12, 'triangle', 0.14); },
  };
}
