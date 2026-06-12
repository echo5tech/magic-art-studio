const fs = require('fs');
let js = fs.readFileSync('./js/app.js', 'utf8');

// Replace btn-audio logic
const oldBtn = `    document.getElementById('btn-audio').addEventListener('click', () => {
      initAudioOnce();
      const muted = window.AudioManager.toggleMute();
      document.getElementById('btn-audio').textContent = muted ? '🔇' : '🔊';
    });`;

const newBtns = `    document.getElementById('btn-sfx').addEventListener('click', () => {
      initAudioOnce();
      const muted = window.AudioManager.toggleSfx();
      document.getElementById('btn-sfx').textContent = muted ? '✨🔇' : '✨🔊';
    });

    document.getElementById('btn-bgm').addEventListener('click', () => {
      initAudioOnce();
      const muted = window.AudioManager.toggleBgm();
      document.getElementById('btn-bgm').textContent = muted ? '🎵🔇' : '🎵🔊';
    });`;

js = js.replace(oldBtn, newBtns);

// Also update initial button state
const oldInitState = `  // Initialize audio button state from localStorage on load
  const isMuted = localStorage.getItem('magicart_muted') === 'true';
  const audioBtn = document.getElementById('btn-audio');
  if (audioBtn) audioBtn.textContent = isMuted ? '🔇' : '🔊';`;

const newInitState = `  // Initialize audio buttons state from localStorage on load
  const isSfxMuted = localStorage.getItem('magicart_sfx_muted') === 'true';
  const isBgmMuted = localStorage.getItem('magicart_bgm_muted') === 'true';
  
  const sfxBtn = document.getElementById('btn-sfx');
  if (sfxBtn) sfxBtn.textContent = isSfxMuted ? '✨🔇' : '✨🔊';

  const bgmBtn = document.getElementById('btn-bgm');
  if (bgmBtn) bgmBtn.textContent = isBgmMuted ? '🎵🔇' : '🎵🔊';`;

js = js.replace(oldInitState, newInitState);

fs.writeFileSync('./js/app.js', js);
console.log("Fixed app.js");
