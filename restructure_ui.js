const fs = require('fs');

let html = fs.readFileSync('./index.html', 'utf8');

// 1. Replace the tools in the toolbar
const toolsRegex = /<div class="toolbar__tools">([\s\S]*?)<\/div>\s*<!-- Divider -->/m;

const newToolbarHTML = `<div class="toolbar__tools">
        <!-- BRUSHES CATEGORY -->
        <button class="tool-btn active" data-tool-category="brushes" data-tooltip="Brushes" id="category-brushes">
          🖌️
        </button>
        <!-- PENS CATEGORY -->
        <button class="tool-btn" data-tool-category="pens" data-tooltip="Pens" id="category-pens">
          🖊️
        </button>
        <!-- SHAPES CATEGORY -->
        <button class="tool-btn" data-tool-category="shapes" data-tooltip="Shapes" id="category-shapes">
          ⬟
        </button>
        <!-- TEXT CATEGORY -->
        <button class="tool-btn" data-tool-category="text" data-tooltip="Text" id="category-text">
          🔤
        </button>
        <!-- STICKERS CATEGORY -->
        <button class="tool-btn" data-tool-category="stickers" data-tooltip="Stickers" id="category-stickers">
          😃
        </button>
        <!-- FILL CATEGORY -->
        <button class="tool-btn" data-tool-category="fill" data-tooltip="Fill" id="category-fill">
          🪣
        </button>
        <!-- ERASER CATEGORY -->
        <button class="tool-btn" data-tool-category="eraser" data-tooltip="Eraser" id="category-eraser">
          🧹
        </button>
      </div>
      <!-- Divider -->`;

html = html.replace(toolsRegex, newToolbarHTML);

// 2. Inject side panel sections for Brushes and Pens
const newSectionsHTML = `
        <!-- Brushes Section -->
        <div class="panel-section" id="section-brushes" style="display: none;">
          <div class="panel-section__title">Choose a Brush</div>
          <div class="grid-buttons">
            <button class="grid-btn" data-subtool="paintbrush" title="Magic Brush">🖌️<br><small>Magic</small></button>
            <button class="grid-btn" data-subtool="rainbow" title="Rainbow Brush">🌈<br><small>Rainbow</small></button>
            <button class="grid-btn" data-subtool="sparkle" title="Sparkle Brush">✨<br><small>Sparkle</small></button>
            <button class="grid-btn" data-subtool="glow" title="Glow Brush">🌟<br><small>Glow</small></button>
            <button class="grid-btn" data-subtool="spray" title="Spray Paint">💨<br><small>Spray</small></button>
          </div>
        </div>

        <!-- Pens Section -->
        <div class="panel-section" id="section-pens" style="display: none;">
          <div class="panel-section__title">Choose a Pen</div>
          <div class="grid-buttons">
            <button class="grid-btn" data-subtool="pencil" title="Pencil">✏️<br><small>Pencil</small></button>
            <button class="grid-btn" data-subtool="marker" title="Marker">🖍️<br><small>Marker</small></button>
            <button class="grid-btn" data-subtool="highlighter" title="Highlighter">🖊️<br><small>Highlight</small></button>
            <button class="grid-btn" data-subtool="crayon" title="Crayon">🧩<br><small>Crayon</small></button>
          </div>
        </div>

        <!-- Colors Section -->`;

html = html.replace('<!-- Colors Section -->', newSectionsHTML);

// 3. Inject Crayon script
html = html.replace('<script src="js/tools/highlighter.js?v=4"></script>', '<script src="js/tools/highlighter.js?v=4"></script>\n  <script src="js/tools/crayon.js?v=4"></script>');

fs.writeFileSync('./index.html', html);
console.log('Successfully updated index.html');
