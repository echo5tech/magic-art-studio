/**
 * Audio — Background music & sound effects manager
 * Uses Web Audio API for low-latency SFX and HTML Audio for background music.
 */
window.AudioManager = (function () {
  'use strict';

  let audioCtx = null;
  let isSfxMuted = false;
  let isBgmMuted = false;
  let isMasterMuted = false;
  let isInitialized = false;
  let bgMusic = null;
  let bgMusicGain = null;
  let masterGain = null;

  // Sound effect definitions (synthesized via Web Audio API)
  const SFX = {
    brush: { type: 'sine', freq: 800, duration: 0.05, volume: 0.08 },
    stamp: { type: 'sine', freq: 600, duration: 0.15, volume: 0.15, freqEnd: 900 },
    fill: { type: 'noise', duration: 0.2, volume: 0.1 },
    sparkle: { type: 'sine', freq: 2000, duration: 0.12, volume: 0.1, freqEnd: 3000 },
    erase: { type: 'noise', duration: 0.06, volume: 0.05 },
    undo: { type: 'sine', freq: 400, duration: 0.08, volume: 0.12, freqEnd: 300 },
    redo: { type: 'sine', freq: 300, duration: 0.08, volume: 0.12, freqEnd: 400 },
    clear: { type: 'noise', duration: 0.3, volume: 0.12 },
    click: { type: 'sine', freq: 1000, duration: 0.04, volume: 0.08 },
    save: { type: 'sine', freq: 523, duration: 0.3, volume: 0.12, freqEnd: 784 },
    glow: { type: 'sine', freq: 600, duration: 0.08, volume: 0.06, freqEnd: 800 },
    spray: { type: 'noise', duration: 0.04, volume: 0.04 },
    shape: { type: 'sine', freq: 500, duration: 0.1, volume: 0.1, freqEnd: 700 },
    text: { type: 'sine', freq: 700, duration: 0.06, volume: 0.08 },
    rainbow: { type: 'sine', freq: 600, duration: 0.05, volume: 0.07, freqEnd: 1200 }
  };

  // Restricted storage (e.g. Safari with cookies blocked) can throw on the
  // mere mention of localStorage — preferences are best-effort
  function readPref(key) {
    try { return localStorage.getItem(key); } catch (err) { return null; }
  }

  function writePref(key, value) {
    try { localStorage.setItem(key, String(value)); } catch (err) { /* not persisted */ }
  }

  /**
   * Resume the context if the browser paused it: 'suspended' is autoplay
   * policy, 'interrupted' is iOS Safari after a call or app switch.
   */
  function resumeContext() {
    if (audioCtx.state !== 'suspended' && audioCtx.state !== 'interrupted') return;
    try {
      audioCtx.resume()?.catch(() => {}); // the next sound retries
    } catch (err) { /* same */ }
  }

  /**
   * Initialize the audio system (must be called from a user gesture).
   */
  function init() {
    if (isInitialized) return;

    try {
      audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      masterGain = audioCtx.createGain();
      masterGain.gain.value = 1.0;
      masterGain.connect(audioCtx.destination);

      // Load mute preferences
      if (readPref('magicart_sfx_muted') === 'true') isSfxMuted = true;
      if (readPref('magicart_bgm_muted') === 'true') isBgmMuted = true;
      if (readPref('magicart_master_muted') === 'true') isMasterMuted = true;

      isInitialized = true;

      // Start background music (unless muted)
      if (!isMasterMuted) startBackgroundMusic();
    } catch (err) {
      console.warn('Audio not available:', err);
    }
  }

  /**
   * Generate and play a simple background music loop using Web Audio.
   */
  function startBackgroundMusic() {
    if (!audioCtx || bgMusic || isBgmMuted) return;
    resumeContext();

    // Create a gentle, looping ambient melody
    bgMusicGain = audioCtx.createGain();
    bgMusicGain.gain.value = 0.03; // Very quiet background
    bgMusicGain.connect(masterGain);

    // Simple pentatonic melody notes (C, D, E, G, A)
    const notes = [261.63, 293.66, 329.63, 392.00, 440.00, 392.00, 329.63, 293.66];
    const noteDuration = 2.0;
    const loopDuration = notes.length * noteDuration;

    function playLoop() {
      if (isBgmMuted || !audioCtx) return;

      const now = audioCtx.currentTime;

      notes.forEach((freq, i) => {
        const osc = audioCtx.createOscillator();
        const noteGain = audioCtx.createGain();

        osc.type = 'sine';
        osc.frequency.value = freq;

        const startTime = now + i * noteDuration;

        // Gentle envelope
        noteGain.gain.setValueAtTime(0, startTime);
        noteGain.gain.linearRampToValueAtTime(0.5, startTime + 0.3);
        noteGain.gain.linearRampToValueAtTime(0.3, startTime + noteDuration * 0.6);
        noteGain.gain.linearRampToValueAtTime(0, startTime + noteDuration - 0.1);

        osc.connect(noteGain);
        noteGain.connect(bgMusicGain);

        osc.start(startTime);
        osc.stop(startTime + noteDuration);
      });

      // Schedule next loop
      bgMusic = setTimeout(playLoop, loopDuration * 1000 - 100);
    }

    playLoop();
  }

  /**
   * Stop background music.
   */
  function stopBackgroundMusic() {
    if (bgMusic) {
      clearTimeout(bgMusic);
      bgMusic = null;
    }
    // Also silence the up-to-16s of notes already scheduled on the audio
    // graph — clearing the timeout alone only stops the NEXT loop
    if (bgMusicGain) {
      try { bgMusicGain.disconnect(); } catch (err) { /* already gone */ }
      bgMusicGain = null;
    }
  }

  /**
   * Play a sound effect.
   * @param {string} name - Name of the SFX from the SFX dictionary
   */
  function play(name) {
    if (!isInitialized || isMasterMuted || isSfxMuted || !audioCtx) return;

    const sfx = SFX[name];
    if (!sfx) return;

    try {
      resumeContext();

      const now = audioCtx.currentTime;

      if (sfx.type === 'noise') {
        // Generate white noise
        const bufferSize = audioCtx.sampleRate * sfx.duration;
        const buffer = audioCtx.createBuffer(1, bufferSize, audioCtx.sampleRate);
        const data = buffer.getChannelData(0);

        for (let i = 0; i < bufferSize; i++) {
          data[i] = Math.random() * 2 - 1;
        }

        const source = audioCtx.createBufferSource();
        source.buffer = buffer;

        const gainNode = audioCtx.createGain();
        gainNode.gain.setValueAtTime(sfx.volume, now);
        gainNode.gain.linearRampToValueAtTime(0, now + sfx.duration);

        // Low-pass filter for softer noise
        const filter = audioCtx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.value = 2000;

        source.connect(filter);
        filter.connect(gainNode);
        gainNode.connect(masterGain);

        source.start(now);
        source.stop(now + sfx.duration);
      } else {
        // Oscillator-based SFX
        const osc = audioCtx.createOscillator();
        const gainNode = audioCtx.createGain();

        osc.type = sfx.type;
        osc.frequency.setValueAtTime(sfx.freq, now);

        if (sfx.freqEnd) {
          osc.frequency.linearRampToValueAtTime(sfx.freqEnd, now + sfx.duration);
        }

        gainNode.gain.setValueAtTime(sfx.volume, now);
        gainNode.gain.linearRampToValueAtTime(0, now + sfx.duration);

        osc.connect(gainNode);
        gainNode.connect(masterGain);

        osc.start(now);
        osc.stop(now + sfx.duration + 0.01);
      }
    } catch (err) {
      // Silently fail — audio is non-critical
    }
  }

  /**
   * Master mute toggle — silences everything (SFX + music) in one tap.
   * This is what the toolbar 🔊 button uses; the granular SFX/music
   * toggles in the side panel still work independently underneath.
   */
  function toggleMute() {
    isMasterMuted = !isMasterMuted;
    if (isMasterMuted) {
      stopBackgroundMusic();
    } else if (!isBgmMuted) {
      startBackgroundMusic();
    }
    writePref('magicart_master_muted', isMasterMuted);
    return isMasterMuted;
  }

  function getMasterMuted() {
    return isMasterMuted;
  }

  /**
   * Toggle SFX mute on/off.
   */
  function toggleSfx() {
    isSfxMuted = !isSfxMuted;
    writePref('magicart_sfx_muted', isSfxMuted);
    return isSfxMuted;
  }

  /**
   * Set BGM mute explicitly (safe to repeat).
   * @returns {boolean} the new muted state
   */
  function setBgmMuted(muted) {
    isBgmMuted = !!muted;
    if (isBgmMuted) {
      stopBackgroundMusic();
    } else if (!isMasterMuted) {
      startBackgroundMusic();
    }
    writePref('magicart_bgm_muted', isBgmMuted);
    return isBgmMuted;
  }

  /**
   * Toggle BGM mute on/off.
   */
  function toggleBgm() {
    return setBgmMuted(!isBgmMuted);
  }

  function getSfxMuted() {
    return isSfxMuted;
  }

  function getBgmMuted() {
    return isBgmMuted;
  }

  return {
    init,
    play,
    toggleMute,
    getMasterMuted,
    toggleSfx,
    getSfxMuted,
    toggleBgm,
    setBgmMuted,
    getBgmMuted,
    stopBackgroundMusic
  };
})();
