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

  function makeThumbnail(layer, paper = false) {
    const thumb = document.createElement('canvas');
    thumb.className = 'layer-item__thumb';
    thumb.width = 40;
    thumb.height = 32;
    const tctx = thumb.getContext('2d');
    // Warm checkerboard backdrop (matches the paper palette) so
    // transparency is visible
    tctx.fillStyle = paper ? '#FFFDF6' : '#F3EDE4';
    tctx.fillRect(0, 0, 40, 32);
    if (!paper) {
      tctx.fillStyle = '#E6DFD4';
      for (let y = 0; y < 32; y += 6) {
        for (let x = (y / 6) % 2 === 0 ? 0 : 6; x < 40; x += 12) {
          tctx.fillRect(x, y, 6, 6);
        }
      }
    }
    tctx.drawImage(layer.canvas, 0, 0, 40, 32);
    thumb.setAttribute('aria-hidden', 'true');
    return thumb;
  }

  function makeOutlineCard(outline) {
    const item = document.createElement('div');
    item.className = 'layer-item layer-item--outline';
    item.dataset.layerId = 'outline';

    const visibility = makeButton('visibility', 'Show Coloring Lines');
    visibility.className = 'layer-item__visibility';
    visibility.textContent = outline.visible ? '👁️' : '🚫';
    visibility.setAttribute('aria-pressed', String(outline.visible));
    visibility.addEventListener('click', () => {
      cm().setOutlineVisible(!outline.visible);
      window.AudioManager.play('click');
    });

    const label = document.createElement('span');
    label.className = 'layer-item__outline-label';
    label.textContent = '🔒 ' + (outline.name || 'Coloring Lines');

    const remove = makeButton('delete', 'Remove Coloring Lines');
    remove.textContent = '🗑️';
    remove.addEventListener('click', () => {
      confirmFn('🗑️', 'Remove coloring lines? Your colors will stay!', () => cm().removeOutlineLayer());
    });

    item.append(visibility, makeThumbnail(outline, true), label, remove);
    return item;
  }

  /**
   * Render the layer list (top layer first).
   */
  function render() {
    if (!listContainer) return;
    // Rebuilding drops keyboard focus, so note which control had it
    const focused = listContainer.contains(document.activeElement) ? document.activeElement : null;
    const focusedLayer = focused?.closest('.layer-item')?.dataset.layerId;
    const focusedControl = focused?.dataset.control;
    // The side panel does the scrolling; emptying the list must not move it
    const scroller = listContainer.closest('.side-panel__content');
    const scrollTop = scroller?.scrollTop;
    listContainer.innerHTML = '';

    const layers = cm().getLayers();
    const activeId = cm().getActiveLayerId();
    const outline = cm().getOutlineLayer?.();
    if (outline) listContainer.appendChild(makeOutlineCard(outline));

    for (let i = layers.length - 1; i >= 0; i--) {
      const layer = layers[i];
      const item = document.createElement('div');
      item.className = 'layer-item' + (layer.id === activeId ? ' active' : '');
      item.dataset.layerId = layer.id;

      // Visibility toggle: the name stays put, aria-pressed says which way it is
      const visBtn = makeButton('visibility', `Show ${layer.name}`);
      visBtn.className = 'layer-item__visibility';
      visBtn.textContent = layer.visible ? '👁️' : '🚫';
      visBtn.setAttribute('aria-pressed', String(layer.visible));
      visBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        cm().setLayerVisible(layer.id, !layer.visible);
        window.AudioManager.play('click');
      });

      // Thumbnail
      const thumb = makeThumbnail(layer);

      // A real button so the keyboard can pick a layer. It has no handler of its
      // own: its click bubbles to the row's.
      const name = makeButton('select', `Select ${layer.name}`);
      name.className = 'layer-item__name';
      name.textContent = layer.name;
      name.setAttribute('aria-pressed', String(layer.id === activeId));

      const opacity = document.createElement('input');
      opacity.type = 'range';
      opacity.className = 'layer-item__opacity';
      opacity.min = '10';
      opacity.max = '100';
      opacity.value = String(Math.round(layer.opacity * 100));
      opacity.setAttribute('aria-label', `${layer.name} opacity`);
      opacity.dataset.control = 'opacity';
      opacity.addEventListener('input', () => {
        cm().setLayerOpacity(layer.id, parseInt(opacity.value, 10) / 100);
      });
      opacity.addEventListener('click', (e) => e.stopPropagation());
      opacity.addEventListener('pointerdown', (e) => e.stopPropagation());

      // Reorder + delete controls
      const controls = document.createElement('div');
      controls.className = 'layer-item__controls';

      const upBtn = makeButton('up', `Move ${layer.name} up`);
      upBtn.textContent = '▲';
      upBtn.disabled = i === layers.length - 1;
      upBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        cm().moveLayer(layer.id, +1);
        window.AudioManager.play('click');
      });

      const downBtn = makeButton('down', `Move ${layer.name} down`);
      downBtn.textContent = '▼';
      downBtn.disabled = i === 0;
      downBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        cm().moveLayer(layer.id, -1);
        window.AudioManager.play('click');
      });

      const delBtn = makeButton('delete', `Delete ${layer.name}`);
      delBtn.textContent = '🗑';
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
      item.appendChild(name);
      item.appendChild(opacity);
      item.appendChild(controls);

      // Select layer on click
      item.addEventListener('click', () => {
        cm().setActiveLayer(layer.id);
        window.AudioManager.play('click');
      });

      listContainer.appendChild(item);
    }

    if (scroller) scroller.scrollTop = scrollTop;
    if (focused) restoreFocus(focusedLayer, focusedControl);
  }

  function makeButton(control, label) {
    const button = document.createElement('button');
    button.type = 'button';
    button.dataset.control = control;
    button.setAttribute('aria-label', label);
    return button;
  }

  /** Focus the equivalent control, or the layer's name if it can't take focus. */
  function restoreFocus(layerId, control) {
    const items = [...listContainer.querySelectorAll('.layer-item')];
    // A deleted layer hands focus to the selected one
    const item = items.find((el) => el.dataset.layerId === layerId)
      || items.find((el) => el.classList.contains('active'));
    if (!item) return;
    const same = item.dataset.layerId === layerId && item.querySelector(`[data-control="${control}"]`);
    // The opacity slider of an unselected row is hidden
    const usable = same && !same.disabled && same.getClientRects().length;
    (usable ? same : item.querySelector('[data-control="select"]'))?.focus();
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
