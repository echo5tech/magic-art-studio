const fs = require('fs');

let js = fs.readFileSync('./js/app.js', 'utf8');

// Define category mapping
const newLogic = `
  // ─── Tool Categories ──────────────────────────────────────
  const toolCategories = {
    paintbrush: 'brushes', rainbow: 'brushes', sparkle: 'brushes', glow: 'brushes', spray: 'brushes',
    pencil: 'pens', marker: 'pens', highlighter: 'pens', crayon: 'pens',
    shape: 'shapes', text: 'text', stamp: 'stickers', fill: 'fill', eraser: 'eraser'
  };

  const lastCategoryTool = {
    brushes: 'paintbrush',
    pens: 'pencil'
  };

  function getCategoryForTool(toolName) {
    return toolCategories[toolName] || 'brushes';
  }

  function setCategory(categoryName) {
    let targetTool = categoryName; // default to category name for shapes, text, stamp, fill, eraser
    if (categoryName === 'brushes') targetTool = lastCategoryTool.brushes;
    if (categoryName === 'pens') targetTool = lastCategoryTool.pens;
    if (categoryName === 'stickers') targetTool = 'stamp';
    if (categoryName === 'shapes') targetTool = 'shape';
    setTool(targetTool);
  }
`;

// Insert the new logic just before `// ─── State Management ───`
js = js.replace('  // ─── State & Initialization ──────────────────────────────', newLogic + '\n  // ─── State & Initialization ──────────────────────────────');

// Update setupToolbarEvents
const oldEvents = `    document.querySelectorAll('.tool-btn[data-tool]')
      .forEach(btn => {
        btn.addEventListener('click', () => {
          setTool(btn.dataset.tool);
        });
      });`;

const newEvents = `    document.querySelectorAll('.tool-btn[data-tool-category]')
      .forEach(btn => {
        btn.addEventListener('click', () => {
          setCategory(btn.dataset.toolCategory);
        });
      });

    document.querySelectorAll('.grid-btn[data-subtool]')
      .forEach(btn => {
        btn.addEventListener('click', () => {
          setTool(btn.dataset.subtool);
        });
      });`;

js = js.replace(oldEvents, newEvents);

// Update updateToolbarActiveState inside setTool
// old: document.querySelectorAll('.tool-btn[data-tool]').forEach(btn => {
//        btn.classList.toggle('active', btn.dataset.tool === toolName);
//      });
const oldActiveState = `    // Update toolbar UI
    document.querySelectorAll('.tool-btn[data-tool]').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.tool === toolName);
    });`;

const newActiveState = `    // Update toolbar UI
    const category = getCategoryForTool(toolName);
    if (category === 'brushes') lastCategoryTool.brushes = toolName;
    if (category === 'pens') lastCategoryTool.pens = toolName;

    document.querySelectorAll('.tool-btn[data-tool-category]').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.toolCategory === category);
    });

    document.querySelectorAll('.grid-btn[data-subtool]').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.subtool === toolName);
    });`;

js = js.replace(oldActiveState, newActiveState);

// Update updatePanelSections
const oldUpdatePanel = `    const sectionColors = document.getElementById('section-colors');
    const sectionSize = document.getElementById('section-size');
    const sectionStickers = document.getElementById('section-stickers');
    const sectionShapes = document.getElementById('section-shapes');
    const sectionLayers = document.getElementById('section-layers');`;

const newUpdatePanel = `    const sectionColors = document.getElementById('section-colors');
    const sectionSize = document.getElementById('section-size');
    const sectionStickers = document.getElementById('section-stickers');
    const sectionShapes = document.getElementById('section-shapes');
    const sectionLayers = document.getElementById('section-layers');
    const sectionBrushes = document.getElementById('section-brushes');
    const sectionPens = document.getElementById('section-pens');`;

js = js.replace(oldUpdatePanel, newUpdatePanel);

const oldPanelDisplay = `    // Default: show colors + size
    sectionColors.style.display = '';
    sectionSize.style.display = '';
    sectionStickers.style.display = 'none';
    sectionShapes.style.display = 'none';
    sectionLayers.style.display = 'none';`;

const newPanelDisplay = `    // Default: show colors + size
    sectionColors.style.display = '';
    sectionSize.style.display = '';
    sectionStickers.style.display = 'none';
    sectionShapes.style.display = 'none';
    sectionLayers.style.display = 'none';
    if (sectionBrushes) sectionBrushes.style.display = 'none';
    if (sectionPens) sectionPens.style.display = 'none';`;

js = js.replace(oldPanelDisplay, newPanelDisplay);

// Update conditions inside updatePanelSections
// For brushes, show sectionBrushes
const oldConditions = `    if (toolName === 'stamp') {
      sectionStickers.style.display = '';`;

const newConditions = `    const category = getCategoryForTool(toolName);

    if (category === 'brushes') {
      if (sectionBrushes) sectionBrushes.style.display = '';
      if (window.innerWidth < 768 && !state.panelOpen) openPanel();
    } else if (category === 'pens') {
      if (sectionPens) sectionPens.style.display = '';
      if (window.innerWidth < 768 && !state.panelOpen) openPanel();
    }

    if (toolName === 'stamp') {
      sectionStickers.style.display = '';`;

js = js.replace(oldConditions, newConditions);

// Add shortcut for Crayon: 'c'
js = js.replace("case 'h': setTool('highlighter'); break;", "case 'h': setTool('highlighter'); break;\n        case 'c': setTool('crayon'); break;");

fs.writeFileSync('./js/app.js', js);
console.log('Successfully updated app.js');
