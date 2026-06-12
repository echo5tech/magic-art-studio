const fs = require('fs');
let html = fs.readFileSync('./index.html', 'utf8');

// Revert the bad change
html = html.replace(
  '<button class="action-btn" id="btn-sfx" title="Toggle Sound Effects">✨🔊</button>\n        <button class="action-btn" id="btn-bgm" title="Toggle Music">🎵🔊</button>\n        <span class="zoom-level" id="zoomLevel">100%</span>',
  '<button class="zoom-btn" id="zoomOut" data-tooltip="Zoom Out">−</button>\n        <span class="zoom-level" id="zoomLevel">100%</span>'
);

// Do the intended change
html = html.replace(
  '<button class="action-btn" id="btn-audio" title="Toggle Sound">🔊</button>',
  '<button class="action-btn" id="btn-sfx" title="Toggle Sound Effects">✨🔊</button>\n        <button class="action-btn" id="btn-bgm" title="Toggle Music">🎵🔊</button>'
);

fs.writeFileSync('./index.html', html);
console.log("Fixed index.html");
