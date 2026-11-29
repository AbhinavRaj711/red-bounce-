// Lightweight retro Web Audio API synthesizer (no external audio files)
const SoundFX = (() => {
  let ctx = null;
  let muted = false;

  function ensureContext() {
    if (muted) return null;
    if (!ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      ctx = new AudioCtx();
    }
    if (ctx.state === "suspended") {
      ctx.resume().catch(() => {});
    }
    return ctx;
  }

  function tone(freqStart, freqEnd, duration, type = "sine", gainPeak = 0.16, delay = 0) {
    const c = ensureContext();
    if (!c) return;

    const now = c.currentTime + delay;
    const osc = c.createOscillator();
    const gain = c.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, now);
    if (freqEnd !== freqStart) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), now + duration);
    }

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(gainPeak, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    gain.connect(c.destination);

    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  function noiseBurst(duration, gainPeak = 0.2) {
    const c = ensureContext();
    if (!c) return;
    const bufferSize = Math.max(1, Math.floor(c.sampleRate * duration));
    const buffer = c.createBuffer(1, bufferSize, c.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * (1 - i / bufferSize);
    }

    const src = c.createBufferSource();
    src.buffer = buffer;

    const filter = c.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 950;

    const gain = c.createGain();
    gain.gain.setValueAtTime(gainPeak, c.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, c.currentTime + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(c.destination);
    src.start();
  }

  return {
    unlock() {
      ensureContext();
    },
    isMuted() {
      return muted;
    },
    toggleMute() {
      muted = !muted;
      return muted;
    },
    playBounce(intensity = 0.5) {
      const vol = Math.min(0.14, 0.04 + intensity * 0.1);
      tone(190, 110, 0.08, "triangle", vol);
    },
    playJump() {
      tone(240, 520, 0.12, "sine", 0.14);
    },
    playRing() {
      tone(784, 988, 0.09, "triangle", 0.15, 0);
      tone(1046, 1318, 0.14, "sine", 0.14, 0.07);
    },
    playCheckpoint() {
      tone(523, 659, 0.1, "sine", 0.14, 0);
      tone(659, 784, 0.1, "sine", 0.14, 0.08);
      tone(784, 1046, 0.18, "triangle", 0.15, 0.16);
    },
    playInflate() {
      tone(160, 440, 0.24, "sawtooth", 0.09);
      tone(220, 520, 0.24, "sine", 0.11, 0.03);
    },
    playDeflate() {
      tone(460, 150, 0.22, "sawtooth", 0.09);
      tone(340, 120, 0.22, "triangle", 0.1, 0.02);
    },
    playPop() {
      noiseBurst(0.22, 0.24);
      tone(300, 75, 0.2, "square", 0.12);
    },
    playPad() {
      tone(320, 880, 0.16, "square", 0.09);
    },
    playGateOpen() {
      tone(440, 440, 0.08, "triangle", 0.12, 0);
      tone(554, 554, 0.08, "triangle", 0.12, 0.08);
      tone(659, 880, 0.22, "triangle", 0.15, 0.16);
    },
    playLevelClear() {
      const notes = [523, 659, 784, 1046];
      notes.forEach((n, idx) => {
        tone(n, n * 1.02, 0.15, "triangle", 0.16, idx * 0.09);
      });
    },
    playGameOver() {
      const notes = [392, 349, 311, 261];
      notes.forEach((n, idx) => {
        tone(n, n * 0.96, 0.18, "sawtooth", 0.09, idx * 0.14);
      });
    }
  };
})();
