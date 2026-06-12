const fs = require('fs');

let js = fs.readFileSync('./js/audio.js', 'utf8');

// Replace state variables
js = js.replace('  let isMuted = false;', '  let isSfxMuted = false;\n  let isBgmMuted = false;');

// Replace init logic
const initOld = `      // Load mute preference
      const savedMute = localStorage.getItem('magicart_muted');
      if (savedMute === 'true') {
        isMuted = true;
        masterGain.gain.value = 0;
      }`;
const initNew = `      // Load mute preferences
      if (localStorage.getItem('magicart_sfx_muted') === 'true') isSfxMuted = true;
      if (localStorage.getItem('magicart_bgm_muted') === 'true') isBgmMuted = true;`;
js = js.replace(initOld, initNew);

// Replace in playLoop
js = js.replace('      if (isMuted || !audioCtx) return;', '      if (isBgmMuted || !audioCtx) return;');

// Replace in play()
js = js.replace('    if (!isInitialized || isMuted || !audioCtx) return;', '    if (!isInitialized || isSfxMuted || !audioCtx) return;');

// Replace the old mute functions
const oldFunctions = `  /**
   * Toggle mute on/off.
   */
  function toggleMute() {
    isMuted = !isMuted;

    if (masterGain) {
      masterGain.gain.value = isMuted ? 0 : 1.0;
    }

    if (isMuted) {
      stopBackgroundMusic();
    } else {
      startBackgroundMusic();
    }

    localStorage.setItem('magicart_muted', isMuted.toString());

    return isMuted;
  }

  /**
   * Check if audio is muted.
   */
  function getMuted() {
    return isMuted;
  }`;

const newFunctions = `  /**
   * Toggle SFX mute on/off.
   */
  function toggleSfx() {
    isSfxMuted = !isSfxMuted;
    localStorage.setItem('magicart_sfx_muted', isSfxMuted.toString());
    return isSfxMuted;
  }

  /**
   * Toggle BGM mute on/off.
   */
  function toggleBgm() {
    isBgmMuted = !isBgmMuted;
    if (isBgmMuted) {
      stopBackgroundMusic();
    } else {
      startBackgroundMusic();
    }
    localStorage.setItem('magicart_bgm_muted', isBgmMuted.toString());
    return isBgmMuted;
  }

  function getSfxMuted() {
    return isSfxMuted;
  }

  function getBgmMuted() {
    return isBgmMuted;
  }`;

js = js.replace(oldFunctions, newFunctions);

// Replace return object
js = js.replace('    toggleMute,\n    getMuted,', '    toggleSfx,\n    getSfxMuted,\n    toggleBgm,\n    getBgmMuted,');

fs.writeFileSync('./js/audio.js', js);
console.log('Successfully updated audio.js');
