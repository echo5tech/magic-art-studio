/**
 * Layers — UI panel for the CanvasManager layer engine (Studio mode)
 *
 * The layer model itself lives in CanvasManager; this module only renders
 * the panel: thumbnails, visibility/opacity controls, reordering, add,
 * delete, and merge. Layer structure changes are not undoable, so delete
 * asks for confirmation via the host-provided confirm dialog.
 */
window.Layers = (function () {
  'use strict';

  let listContainer = null;
  let confirmFn = null; // host confirm dialog: (icon, message, onConfirm) => void

  function cm() {
    return window.CanvasManager;
  }

  /**
   * Wire up the panel. Call once after CanvasManager.init().
   * @param {HTMLElement} container - the #layerList element
   * @param {function} confirmDialog - host confirm dialog function
   */
  function init(container, confirmDialog) {
    listContainer = container;
    confirmFn = confirmDialog;

    cm().onLayersChanged(render);

    document.getElementById('addLayerBtn')?.addEventListener('click', () => {
      const layer = cm().addLayer();
      if (!layer) {
        window.showToast && window.showToast('🗂️ Maximum 5 layers!', 1800);
        return;
      }
      window.AudioManager.play('click');
    });

    document.getElementById('mergeLayersBtn')?.addEventListener('click', () => {
      if (cm().getLayers().length <= 1) return;
      confirmFn('📑', 'Merge all layers into one?', () => {
        cm().mergeAll();
        window.AudioManager.play('click');
      });
    });
  }

  function makeThumbnail(layer) {
    const thumb = document.createElement('canvas');
    thumb.className = 'layer-item__thumb';
    thumb.width = 40;
    thumb.height = 32;
    const tctx = thumb.getContext('2d');
    // Warm checkerboard backdrop (matches the paper palette) so
    // transparency is visible
    tctx.fillStyle = '#F3EDE4';
    tctx.fillRect(0, 0, 40, 32);
    tctx.fillStyle = '#E6DFD4';
    for (let y = 0; y < 32; y += 6) {
      for (let x = (y / 6) % 2 === 0 ? 0 : 6; x < 40; x += 12) {
        tctx.fillRect(x, y, 6, 6);
      }
    }
    tctx.drawImage(layer.canvas, 0, 0, 40, 32);
    return thumb;
  }

  /**
   * Render the layer list (top layer first).
   */
  function render() {
    if (!listContainer) return;
    listContainer.innerHTML = '';

    const layers = cm().getLayers();
    const activeId = cm().getActiveLayerId();

    for (let i = layers.length - 1; i >= 0; i--) {
      const layer = layers[i];
      const item = document.createElement('div');
      item.className = 'layer-item' + (layer.id === activeId ? ' active' : '');

      // Visibility toggle
      const visBtn = document.createElement('button');
      visBtn.className = 'layer-item__visibility';
      visBtn.textContent = layer.visible ? '👁️' : '🚫';
      visBtn.setAttribute('aria-label', layer.visible ? `Hide ${layer.name}` : `Show ${layer.name}`);
      visBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        cm().setLayerVisible(layer.id, !layer.visible);
        window.AudioManager.play('click');
      });

      // Thumbnail
      const thumb = makeThumbnail(layer);

      // Name + opacity
      const body = document.createElement('div');
      body.className = 'layer-item__body';

      const name = document.createElement('span');
      name.className = 'layer-item__name';
      name.textContent = layer.name;

      const opacity = document.createElement('input');
      opacity.type = 'range';
      opacity.className = 'layer-item__opacity';
      opacity.min = '10';
      opacity.max = '100';
      opacity.value = String(Math.round(layer.opacity * 100));
      opacity.setAttribute('aria-label', `${layer.name} opacity`);
      opacity.addEventListener('input', () => {
        cm().setLayerOpacity(layer.id, parseInt(opacity.value, 10) / 100);
      });
      opacity.addEventListener('click', (e) => e.stopPropagation());
      opacity.addEventListener('pointerdown', (e) => e.stopPropagation());

      body.appendChild(name);
      body.appendChild(opacity);

      // Reorder + delete controls
      const controls = document.createElement('div');
      controls.className = 'layer-item__controls';

      const upBtn = document.createElement('button');
      upBtn.textContent = '▲';
      upBtn.setAttribute('aria-label', `Move ${layer.name} up`);
      upBtn.disabled = i === layers.length - 1;
      upBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        cm().moveLayer(layer.id, +1);
        window.AudioManager.play('click');
      });

      const downBtn = document.createElement('button');
      downBtn.textContent = '▼';
      downBtn.setAttribute('aria-label', `Move ${layer.name} down`);
      downBtn.disabled = i === 0;
      downBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        cm().moveLayer(layer.id, -1);
        window.AudioManager.play('click');
      });

      const delBtn = document.createElement('button');
      delBtn.textContent = '🗑';
      delBtn.setAttribute('aria-label', `Delete ${layer.name}`);
      delBtn.disabled = layers.length <= 1;
      delBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        confirmFn('🗑️', `Delete "${layer.name}"? This can't be undone!`, () => {
          cm().deleteLayer(layer.id);
          window.AudioManager.play('clear');
        });
      });

      controls.appendChild(upBtn);
      controls.appendChild(downBtn);
      controls.appendChild(delBtn);

      item.appendChild(visBtn);
      item.appendChild(thumb);
      item.appendChild(body);
      item.appendChild(controls);

      // Select layer on click
      item.addEventListener('click', () => {
        cm().setActiveLayer(layer.id);
        window.AudioManager.play('click');
      });

      listContainer.appendChild(item);
    }
  }

  /** Refresh thumbnails after strokes (call when panel is visible). */
  function refresh() {
    render();
  }

  return {
    init,
    render,
    refresh
  };
})();
