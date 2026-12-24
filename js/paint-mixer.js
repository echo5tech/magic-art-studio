/**
 * Paint Puddle Mixer — Tactile RYB pigment mixing modal for Rainbow Attic.
 * Self-contained classic-script IIFE exposing window.PaintMixer.
 * Zero external URLs, zero ESM imports/exports, guarded localStorage.
 */
window.PaintMixer = (function () {
  'use strict';

  const STYLE_ID = 'paint-mixer-fallback-css';
  const MODAL_ID = 'paintMixerModal';
  const STORAGE_KEY = 'magicart_mixed_colors';
  const MAX_SAVED_MIXES = 4;
  const SWIRL_CHIME_MS = 140;
  const MAX_SWIRLS = 24;
  const MAX_SWIRL_POINTS = 40;

  // 8 tactile Montessori paint tube pigments
  const PIGMENTS = [
    { name: 'Sunny Yellow', shortName: 'Yellow', hex: '#FFD12A' },
    { name: 'Berry Red', shortName: 'Red', hex: '#E63946' },
    { name: 'Ocean Blue', shortName: 'Blue', hex: '#2563EB' },
    { name: 'Cloud White', shortName: 'White', hex: '#FFFFFF' },
    { name: 'Mint Teal', shortName: 'Mint', hex: '#2EC4B6' },
    { name: 'Peach Coral', shortName: 'Coral', hex: '#FF7F6B' },
    { name: 'Soft Lavender', shortName: 'Lavender', hex: '#9B7EDE' },
    { name: 'Charcoal', shortName: 'Charcoal', hex: '#252422' }
  ];

  // Calibrated RYB cube corners in RGB [0..255]:
  // (r, y, b) in {0, 1}^3
  const C000 = [255, 255, 255]; // White     #FFFFFF
  const C100 = [230,  57,  70]; // Red       #E63946
  const C010 = [255, 209,  42]; // Yellow    #FFD12A
  const C001 = [ 37,  99, 235]; // Blue      #2563EB
  const C110 = [251, 133,   0]; // Orange    #FB8500
  const C011 = [ 42, 168,  74]; // Green     #2AA84A
  const C101 = [123,  44, 191]; // Purple    #7B2CBF
  const C111 = [ 37,  36,  34]; // Charcoal  #252422

  const RYB_CORNERS = [
    { ryb: [0, 0, 0], rgb: C000 },
    { ryb: [1, 0, 0], rgb: C100 },
    { ryb: [0, 1, 0], rgb: C010 },
    { ryb: [0, 0, 1], rgb: C001 },
    { ryb: [1, 1, 0], rgb: C110 },
    { ryb: [0, 1, 1], rgb: C011 },
    { ryb: [1, 0, 1], rgb: C101 },
    { ryb: [1, 1, 1], rgb: C111 }
  ];

  const EXACT_COLOR_NAMES = {
    '#FFFFFF': 'Cloud White',
    '#FFD12A': 'Sunny Yellow',
    '#E63946': 'Berry Red',
    '#2563EB': 'Ocean Blue',
    '#2EC4B6': 'Mint Teal',
    '#FF7F6B': 'Peach Coral',
    '#9B7EDE': 'Soft Lavender',
    '#252422': 'Charcoal',
    '#FB8500': 'Tangerine Orange',
    '#2AA84A': 'Meadow Green',
    '#7B2CBF': 'Grape Purple'
  };

  // Module state
  let initialized = false;
  let openState = false;
  let drops = [];
  let currentColor = '#FFFFFF';
  let savedMixes = [];
  let swirls = [];
  let activeSwirl = null;
  let activePointerId = null;
  let lastChimeAt = 0;
  let activeOnCommit = null;
  let previousFocusEl = null;

  // Cached DOM references
  let modalEl = null;
  let dialogEl = null;
  let closeBtnEl = null;
  let canvasEl = null;
  let colorNameEl = null;
  let colorHexEl = null;
  let sourceWellAEl = null;
  let sourceWellBEl = null;
  let sourcePlusEl = null;
  let swirlHintEl = null;
  let savedContainerEl = null;
  let resetBtnEl = null;
  let nativeBtnEl = null;
  let applyBtnEl = null;
  let keydownBound = false;

  // ── Math & Color Utilities ───────────────────────────────────────────────

  function clamp(value, min, max) {
    if (value < min) return min;
    if (value > max) return max;
    return value;
  }

  function normalizeHex(input) {
    if (typeof input !== 'string') return null;
    const cleaned = input.trim().replace(/^#/, '');
    if (/^[0-9a-fA-F]{3}$/.test(cleaned)) {
      const expanded = cleaned[0] + cleaned[0] + cleaned[1] + cleaned[1] + cleaned[2] + cleaned[2];
      return '#' + expanded.toUpperCase();
    }
    if (/^[0-9a-fA-F]{6}$/.test(cleaned)) {
      return '#' + cleaned.toUpperCase();
    }
    return null;
  }

  function hexToRgb(hex) {
    const norm = normalizeHex(hex) || '#FFFFFF';
    return [
      parseInt(norm.slice(1, 3), 16),
      parseInt(norm.slice(3, 5), 16),
      parseInt(norm.slice(5, 7), 16)
    ];
  }

  function rgbToHex(r, g, b) {
    const rr = clamp(Math.round(r), 0, 255).toString(16).padStart(2, '0');
    const gg = clamp(Math.round(g), 0, 255).toString(16).padStart(2, '0');
    const bb = clamp(Math.round(b), 0, 255).toString(16).padStart(2, '0');
    return ('#' + rr + gg + bb).toUpperCase();
  }

  /**
   * Trilinear interpolation of the calibrated RYB cube -> float RGB [0..255].
   */
  function rybToRgbFloat(r, y, b) {
    const cr = clamp(r, 0, 1);
    const cy = clamp(y, 0, 1);
    const cb = clamp(b, 0, 1);
    const ir = 1 - cr;
    const iy = 1 - cy;
    const ib = 1 - cb;

    const w000 = ir * iy * ib;
    const w100 = cr * iy * ib;
    const w010 = ir * cy * ib;
    const w001 = ir * iy * cb;
    const w110 = cr * cy * ib;
    const w011 = ir * cy * cb;
    const w101 = cr * iy * cb;
    const w111 = cr * cy * cb;

    return [
      C000[0] * w000 + C100[0] * w100 + C010[0] * w010 + C001[0] * w001 +
        C110[0] * w110 + C011[0] * w011 + C101[0] * w101 + C111[0] * w111,
      C000[1] * w000 + C100[1] * w100 + C010[1] * w010 + C001[1] * w001 +
        C110[1] * w110 + C011[1] * w011 + C101[1] * w101 + C111[1] * w111,
      C000[2] * w000 + C100[2] * w100 + C010[2] * w010 + C001[2] * w001 +
        C110[2] * w110 + C011[2] * w011 + C101[2] * w101 + C111[2] * w111
    ];
  }

  function rybToRgb(r, y, b) {
    const out = rybToRgbFloat(r, y, b);
    return [
      clamp(Math.round(out[0]), 0, 255),
      clamp(Math.round(out[1]), 0, 255),
      clamp(Math.round(out[2]), 0, 255)
    ];
  }

  /**
   * Partial derivatives of rybToRgbFloat at (r, y, b) for Gauss-Newton / coordinate descent.
   */
  function rybJacobian(r, y, b) {
    const ir = 1 - r;
    const iy = 1 - y;
    const ib = 1 - b;

    const dr = [0, 0, 0];
    const dy = [0, 0, 0];
    const db = [0, 0, 0];

    for (let c = 0; c < 3; c++) {
      dr[c] =
        (C100[c] - C000[c]) * iy * ib +
        (C110[c] - C010[c]) * y * ib +
        (C101[c] - C001[c]) * iy * b +
        (C111[c] - C011[c]) * y * b;
      dy[c] =
        (C010[c] - C000[c]) * ir * ib +
        (C110[c] - C100[c]) * r * ib +
        (C011[c] - C001[c]) * ir * b +
        (C111[c] - C101[c]) * r * b;
      db[c] =
        (C001[c] - C000[c]) * ir * iy +
        (C101[c] - C100[c]) * r * iy +
        (C011[c] - C010[c]) * ir * y +
        (C111[c] - C110[c]) * r * y;
    }

    return [dr, dy, db];
  }

  /**
   * Solve a 3x3 linear system A * x = rhs via Gaussian elimination with partial pivoting.
   */
  function solve3x3(A, rhs) {
    const m = [
      [A[0][0], A[0][1], A[0][2], rhs[0]],
      [A[1][0], A[1][1], A[1][2], rhs[1]],
      [A[2][0], A[2][1], A[2][2], rhs[2]]
    ];

    for (let col = 0; col < 3; col++) {
      let pivotRow = col;
      let maxAbs = Math.abs(m[col][col]);
      for (let row = col + 1; row < 3; row++) {
        const val = Math.abs(m[row][col]);
        if (val > maxAbs) {
          maxAbs = val;
          pivotRow = row;
        }
      }
      if (maxAbs < 1e-10) return null;
      if (pivotRow !== col) {
        const tmp = m[col];
        m[col] = m[pivotRow];
        m[pivotRow] = tmp;
      }
      const pivot = m[col][col];
      for (let row = col + 1; row < 3; row++) {
        const factor = m[row][col] / pivot;
        for (let k = col; k < 4; k++) {
          m[row][k] -= factor * m[col][k];
        }
      }
    }

    const x = [0, 0, 0];
    for (let row = 2; row >= 0; row--) {
      let sum = m[row][3];
      for (let col = row + 1; col < 3; col++) {
        sum -= m[row][col] * x[col];
      }
      x[row] = sum / m[row][row];
    }
    return x;
  }

  /**
   * Accurate inversion of the calibrated RYB trilinear cube: RGB [0..255] -> RYB [0..1]^3.
   * Fast-paths the 8 exact corners, then uses damped Gauss-Newton + exact coordinate polish.
   */
  function rgbToRyb(R, G, B) {
    for (let i = 0; i < RYB_CORNERS.length; i++) {
      const corner = RYB_CORNERS[i];
      if (
        Math.abs(R - corner.rgb[0]) <= 0.5 &&
        Math.abs(G - corner.rgb[1]) <= 0.5 &&
        Math.abs(B - corner.rgb[2]) <= 0.5
      ) {
        return [corner.ryb[0], corner.ryb[1], corner.ryb[2]];
      }
    }

    // Pick closest corner as a smart starting seed, blended gently toward cube interior
    let bestCorner = RYB_CORNERS[0];
    let bestCornerDist = Infinity;
    for (let i = 0; i < RYB_CORNERS.length; i++) {
      const c = RYB_CORNERS[i].rgb;
      const d = (R - c[0]) * (R - c[0]) + (G - c[1]) * (G - c[1]) + (B - c[2]) * (B - c[2]);
      if (d < bestCornerDist) {
        bestCornerDist = d;
        bestCorner = RYB_CORNERS[i];
      }
    }

    let r = bestCorner.ryb[0] * 0.65 + 0.175;
    let y = bestCorner.ryb[1] * 0.65 + 0.175;
    let b = bestCorner.ryb[2] * 0.65 + 0.175;

    const target = [R, G, B];

    // 14 damped Gauss-Newton steps + exact 1D coordinate polish
    for (let iter = 0; iter < 16; iter++) {
      const f = rybToRgbFloat(r, y, b);
      const err = [target[0] - f[0], target[1] - f[1], target[2] - f[2]];
      const errSq = err[0] * err[0] + err[1] * err[1] + err[2] * err[2];
      if (errSq < 1e-6) break;

      const J = rybJacobian(r, y, b);

      // Build normal equations (J^T * J + lambda * I) * delta = J^T * err
      const JTJ = [
        [0, 0, 0],
        [0, 0, 0],
        [0, 0, 0]
      ];
      const JTe = [0, 0, 0];
      const lambda = 1e-2;
      for (let i = 0; i < 3; i++) {
        JTe[i] = J[i][0] * err[0] + J[i][1] * err[1] + J[i][2] * err[2];
        for (let j = 0; j < 3; j++) {
          JTJ[i][j] = J[i][0] * J[j][0] + J[i][1] * J[j][1] + J[i][2] * J[j][2];
        }
        JTJ[i][i] += lambda;
      }

      const step = solve3x3(JTJ, JTe);
      let improved = false;
      if (step) {
        const nr = clamp(r + step[0], 0, 1);
        const ny = clamp(y + step[1], 0, 1);
        const nb = clamp(b + step[2], 0, 1);
        const nf = rybToRgbFloat(nr, ny, nb);
        const nErrSq =
          (target[0] - nf[0]) * (target[0] - nf[0]) +
          (target[1] - nf[1]) * (target[1] - nf[1]) +
          (target[2] - nf[2]) * (target[2] - nf[2]);
        if (nErrSq < errSq) {
          r = nr;
          y = ny;
          b = nb;
          improved = true;
        }
      }

      // Exact coordinate-descent step (handles active box constraints cleanly)
      if (!improved || iter >= 10) {
        const coords = [r, y, b];
        for (let axis = 0; axis < 3; axis++) {
          const cf = rybToRgbFloat(coords[0], coords[1], coords[2]);
          const ce = [target[0] - cf[0], target[1] - cf[1], target[2] - cf[2]];
          const cJ = rybJacobian(coords[0], coords[1], coords[2])[axis];
          const denom = cJ[0] * cJ[0] + cJ[1] * cJ[1] + cJ[2] * cJ[2];
          if (denom > 1e-8) {
            const delta = (ce[0] * cJ[0] + ce[1] * cJ[1] + ce[2] * cJ[2]) / denom;
            coords[axis] = clamp(coords[axis] + delta, 0, 1);
          }
        }
        r = coords[0];
        y = coords[1];
        b = coords[2];
      }
    }

    return [r, y, b];
  }

  /**
   * Density-preserving weighted RYB blend across an array of { hex, weight } drops.
   */
  function mixDropsRYB(dropList) {
    if (!Array.isArray(dropList) || dropList.length === 0) {
      return '#FFFFFF';
    }

    let firstHex = null;
    let allSame = true;
    let totalWeight = 0;
    const valid = [];

    for (let i = 0; i < dropList.length; i++) {
      const item = dropList[i];
      const norm = normalizeHex(item && item.hex);
      if (!norm) continue;
      const w = (typeof item.weight === 'number' && isFinite(item.weight) && item.weight > 0)
        ? item.weight
        : 1;
      if (firstHex === null) {
        firstHex = norm;
      } else if (norm !== firstHex) {
        allSame = false;
      }
      totalWeight += w;
      valid.push({ hex: norm, weight: w });
    }

    if (valid.length === 0 || totalWeight <= 0) return '#FFFFFF';
    if (allSame) return firstHex;

    let rM = 0;
    let yM = 0;
    let bM = 0;
    let dTarget = 0;

    for (let i = 0; i < valid.length; i++) {
      const frac = valid[i].weight / totalWeight;
      const rgb = hexToRgb(valid[i].hex);
      const ryb = rgbToRyb(rgb[0], rgb[1], rgb[2]);
      const density = Math.max(ryb[0], ryb[1], ryb[2]);
      rM += frac * ryb[0];
      yM += frac * ryb[1];
      bM += frac * ryb[2];
      dTarget += frac * density;
    }

    const mMax = Math.max(rM, yM, bM);
    if (mMax > 1e-6 && dTarget > mMax) {
      const scale = dTarget / mMax;
      rM = clamp(rM * scale, 0, 1);
      yM = clamp(yM * scale, 0, 1);
      bM = clamp(bM * scale, 0, 1);
    }

    const mixedRgb = rybToRgb(rM, yM, bM);
    return rgbToHex(mixedRgb[0], mixedRgb[1], mixedRgb[2]);
  }

  /**
   * Density-preserving RYB pigment mix of two hex colors.
   */
  function mixRYB(colorA, colorB, ratio) {
    const hexA = normalizeHex(colorA) || '#FFFFFF';
    const hexB = normalizeHex(colorB) || '#FFFFFF';
    const t = clamp(typeof ratio === 'number' && isFinite(ratio) ? ratio : 0.5, 0, 1);

    if (t <= 0) return hexA;
    if (t >= 1) return hexB;
    if (hexA === hexB) return hexA;

    const rgbA = hexToRgb(hexA);
    const rgbB = hexToRgb(hexB);
    const rybA = rgbToRyb(rgbA[0], rgbA[1], rgbA[2]);
    const rybB = rgbToRyb(rgbB[0], rgbB[1], rgbB[2]);

    const dA = Math.max(rybA[0], rybA[1], rybA[2]);
    const dB = Math.max(rybB[0], rybB[1], rybB[2]);

    let rM = (1 - t) * rybA[0] + t * rybB[0];
    let yM = (1 - t) * rybA[1] + t * rybB[1];
    let bM = (1 - t) * rybA[2] + t * rybB[2];

    const dTarget = (1 - t) * dA + t * dB;
    const mMax = Math.max(rM, yM, bM);
    if (mMax > 1e-6 && dTarget > mMax) {
      const scale = dTarget / mMax;
      rM = clamp(rM * scale, 0, 1);
      yM = clamp(yM * scale, 0, 1);
      bM = clamp(bM * scale, 0, 1);
    }

    const outRgb = rybToRgb(rM, yM, bM);
    return rgbToHex(outRgb[0], outRgb[1], outRgb[2]);
  }

  /**
   * Kid-friendly color name description for any hex color.
   */
  function describeColorName(hex) {
    const norm = normalizeHex(hex) || '#FFFFFF';
    if (EXACT_COLOR_NAMES[norm]) return EXACT_COLOR_NAMES[norm];

    const rgb = hexToRgb(norm);
    const r = rgb[0] / 255;
    const g = rgb[1] / 255;
    const b = rgb[2] / 255;
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    const l = (max + min) / 2;
    const d = max - min;
    const s = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1));

    if (l >= 0.94 && s < 0.16) return 'Cloud White';
    if (l <= 0.16) return 'Midnight Charcoal';
    if (s < 0.14) {
      if (l > 0.68) return 'Warm Silver';
      if (l > 0.4) return 'Pebble Gray';
      return 'Storm Slate';
    }

    let h = 0;
    if (d !== 0) {
      if (max === r) h = ((g - b) / d + (g < b ? 6 : 0)) * 60;
      else if (max === g) h = ((b - r) / d + 2) * 60;
      else h = ((r - g) / d + 4) * 60;
    }

    const isLight = l > 0.68;
    const isDark = l < 0.36;

    if (h < 14 || h >= 345) {
      if (isLight) return 'Blush Pink';
      if (isDark) return 'Ruby Berry';
      return 'Berry Red';
    }
    if (h < 34) {
      if (isLight) return 'Soft Peach';
      if (isDark) return 'Warm Cinnamon';
      return 'Tangerine Orange';
    }
    if (h < 52) {
      if (isLight) return 'Buttercream';
      if (isDark) return 'Honey Brown';
      return 'Marigold Gold';
    }
    if (h < 72) {
      if (isLight) return 'Lemon Cream';
      if (isDark) return 'Olive Gold';
      return 'Sunny Yellow';
    }
    if (h < 108) {
      if (isLight) return 'Spring Sprout';
      if (isDark) return 'Moss Green';
      return 'Lime Leaf';
    }
    if (h < 155) {
      if (isLight) return 'Mint Leaf';
      if (isDark) return 'Forest Green';
      return 'Meadow Green';
    }
    if (h < 192) {
      if (isLight) return 'Aqua Mist';
      if (isDark) return 'Deep Lagoon';
      return 'Seafoam Teal';
    }
    if (h < 222) {
      if (isLight) return 'Baby Blue';
      if (isDark) return 'Deep Ocean';
      return 'Sky Blue';
    }
    if (h < 255) {
      if (isLight) return 'Periwinkle';
      if (isDark) return 'Midnight Blue';
      return 'Ocean Blue';
    }
    if (h < 288) {
      if (isLight) return 'Soft Lavender';
      if (isDark) return 'Plum Purple';
      return 'Grape Purple';
    }
    if (h < 325) {
      if (isLight) return 'Cotton Candy';
      if (isDark) return 'Mulberry';
      return 'Berry Magenta';
    }
    if (isLight) return 'Petal Pink';
    if (isDark) return 'Cranberry';
    return 'Rose Pink';
  }

  function isLightColor(hex) {
    const rgb = hexToRgb(hex);
    const luma = 0.299 * rgb[0] + 0.587 * rgb[1] + 0.114 * rgb[2];
    return luma > 215;
  }

  function playGentleClick(throttled) {
    const now = Date.now();
    if (throttled && now - lastChimeAt < SWIRL_CHIME_MS) return;
    lastChimeAt = now;
    try {
      if (window.AudioManager && typeof window.AudioManager.play === 'function') {
        window.AudioManager.play('click');
      }
    } catch (err) {
      // Audio is best-effort
    }
  }

  // ── Guarded localStorage Persistence ─────────────────────────────────────

  function loadSavedMixes() {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) return [];
      const deduped = [];
      const seen = Object.create(null);
      for (let i = 0; i < parsed.length && deduped.length < MAX_SAVED_MIXES; i++) {
        const norm = normalizeHex(parsed[i]);
        if (norm && !seen[norm]) {
          seen[norm] = true;
          deduped.push(norm);
        }
      }
      return deduped;
    } catch (err) {
      return null;
    }
  }

  function persistSavedMixes() {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(savedMixes));
    } catch (err) {
      // Storage may be unavailable in restricted contexts
    }
  }

  function recordSavedMix(hex) {
    const norm = normalizeHex(hex);
    if (!norm) return;
    const next = [norm];
    for (let i = 0; i < savedMixes.length && next.length < MAX_SAVED_MIXES; i++) {
      if (savedMixes[i].toUpperCase() !== norm) {
        next.push(savedMixes[i].toUpperCase());
      }
    }
    savedMixes = next;
    persistSavedMixes();
    renderSavedMixes();
  }

  // ── Zero-Specificity Fallback Stylesheet ─────────────────────────────────

  function injectFallbackStyles() {
    if (typeof document === 'undefined' || !document.head) return;
    if (document.getElementById(STYLE_ID)) return;

    const style = document.createElement('style');
    style.id = STYLE_ID;
    style.textContent = [
      ':where(#paintMixerModal) {',
      '  position: fixed;',
      '  inset: 0;',
      '  z-index: 520;',
      '  display: flex;',
      '  align-items: center;',
      '  justify-content: center;',
      '  padding: 16px;',
      '  background: rgba(30, 28, 24, 0.42);',
      '  visibility: hidden;',
      '  pointer-events: none;',
      '  opacity: 0;',
      '  box-sizing: border-box;',
      '  font-family: var(--font-display, "Nunito", -apple-system, BlinkMacSystemFont, system-ui, sans-serif);',
      '  transition: opacity 180ms ease, visibility 180ms ease;',
      '}',
      ':where(#paintMixerModal.visible) {',
      '  visibility: visible;',
      '  pointer-events: auto;',
      '  opacity: 1;',
      '}',
      ':where(#paintMixerModal *, #paintMixerModal *::before, #paintMixerModal *::after) {',
      '  box-sizing: border-box;',
      '}',
      ':where(#paintMixerModal .paint-mixer__dialog) {',
      '  position: relative;',
      '  width: 100%;',
      '  max-width: 520px;',
      '  max-height: 88vh;',
      '  display: flex;',
      '  flex-direction: column;',
      '  overflow: hidden;',
      '  border-radius: 24px;',
      '  background: var(--bg-card, var(--bg-panel-solid, #FEFDFB));',
      '  color: var(--text-primary, #41473F);',
      '  border: 1px solid var(--border-light, rgba(61, 58, 53, 0.1));',
      '  box-shadow: 0 18px 48px rgba(30, 28, 24, 0.18);',
      '}',
      ':where(#paintMixerModal .paint-mixer__header) {',
      '  display: flex;',
      '  align-items: center;',
      '  justify-content: space-between;',
      '  gap: 12px;',
      '  padding: 14px 18px;',
      '  border-bottom: 1px solid var(--border-light, rgba(61, 58, 53, 0.1));',
      '  flex-shrink: 0;',
      '}',
      ':where(#paintMixerTitle) {',
      '  margin: 0;',
      '  font-family: var(--font-display, "Nunito", -apple-system, BlinkMacSystemFont, system-ui, sans-serif);',
      '  font-size: 1.15rem;',
      '  font-weight: 800;',
      '  line-height: 1.25;',
      '  color: var(--text-primary, #41473F);',
      '  min-width: 0;',
      '}',
      ':where(#paintMixerClose) {',
      '  width: 44px;',
      '  height: 44px;',
      '  min-width: 44px;',
      '  min-height: 44px;',
      '  flex: 0 0 44px;',
      '  display: inline-flex;',
      '  align-items: center;',
      '  justify-content: center;',
      '  padding: 0;',
      '  border: 1px solid var(--border-light, rgba(61, 58, 53, 0.1));',
      '  border-radius: 14px;',
      '  background: var(--bg-secondary, #F3EDE4);',
      '  color: var(--text-primary, #41473F);',
      '  cursor: pointer;',
      '  transition: transform 140ms ease, background-color 140ms ease;',
      '}',
      ':where(#paintMixerClose:hover) {',
      '  background: var(--bg-primary, #FAF7F2);',
      '}',
      ':where(#paintMixerClose:active) {',
      '  transform: scale(0.95);',
      '}',
      ':where(#paintMixerClose svg) {',
      '  width: 20px;',
      '  height: 20px;',
      '  pointer-events: none;',
      '}',
      ':where(#paintMixerModal .paint-mixer__body) {',
      '  flex: 1 1 auto;',
      '  min-height: 0;',
      '  overflow-y: auto;',
      '  overflow-x: hidden;',
      '  overscroll-behavior: contain;',
      '  padding: 16px;',
      '  display: flex;',
      '  flex-direction: column;',
      '  gap: 14px;',
      '}',
      ':where(#paintMixerModal .paint-mixer__stage) {',
      '  display: flex;',
      '  flex-direction: column;',
      '  gap: 10px;',
      '  min-width: 0;',
      '}',
      ':where(#paintMixerModal .paint-mixer__bowl) {',
      '  position: relative;',
      '  width: 100%;',
      '  border-radius: 22px;',
      '  padding: 8px;',
      '  background: var(--bg-secondary, #F3EDE4);',
      '  border: 1.5px solid var(--border-medium, rgba(61, 58, 53, 0.16));',
      '  box-shadow: inset 0 3px 10px rgba(40, 35, 28, 0.12), 0 1px 0 rgba(255, 255, 255, 0.4);',
      '  overflow: hidden;',
      '}',
      ':where(#paintPuddleCanvas) {',
      '  display: block;',
      '  width: 100%;',
      '  height: 132px;',
      '  border-radius: 15px;',
      '  cursor: grab;',
      '  touch-action: none;',
      '  user-select: none;',
      '  -webkit-user-select: none;',
      '}',
      ':where(#paintPuddleCanvas:active) {',
      '  cursor: grabbing;',
      '}',
      ':where(#paintMixerModal .paint-mixer__readout) {',
      '  display: flex;',
      '  align-items: center;',
      '  justify-content: space-between;',
      '  gap: 10px;',
      '  flex-wrap: wrap;',
      '  padding: 8px 12px;',
      '  border-radius: 14px;',
      '  background: var(--bg-primary, #FAF7F2);',
      '  border: 1px solid var(--border-light, rgba(61, 58, 53, 0.1));',
      '}',
      ':where(#paintMixerModal .paint-mixer__meta) {',
      '  display: flex;',
      '  align-items: baseline;',
      '  gap: 8px;',
      '  flex-wrap: wrap;',
      '  min-width: 0;',
      '}',
      ':where(#paintMixerColorName) {',
      '  font-size: 0.96rem;',
      '  font-weight: 800;',
      '  color: var(--text-primary, #41473F);',
      '}',
      ':where(#paintMixerColorHex) {',
      '  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;',
      '  font-size: 0.78rem;',
      '  font-weight: 700;',
      '  color: var(--text-secondary, #74786D);',
      '}',
      ':where(#paintMixerModal .paint-mixer__sources) {',
      '  display: inline-flex;',
      '  align-items: center;',
      '  gap: 6px;',
      '  flex-shrink: 0;',
      '}',
      ':where(#paintMixerModal .paint-mixer__source-well) {',
      '  width: 22px;',
      '  height: 22px;',
      '  border-radius: 50%;',
      '  border: 1.5px solid var(--border-medium, rgba(61, 58, 53, 0.16));',
      '  background: var(--bg-secondary, #F3EDE4);',
      '  box-shadow: inset 0 2px 4px rgba(0, 0, 0, 0.12);',
      '}',
      ':where(#paintMixerModal .paint-mixer__source-plus) {',
      '  font-size: 0.8rem;',
      '  font-weight: 800;',
      '  color: var(--text-secondary, #74786D);',
      '}',
      ':where(#paintMixerModal .paint-mixer__swirl-hint) {',
      '  margin: 0;',
      '  font-size: 0.76rem;',
      '  font-weight: 600;',
      '  color: var(--text-secondary, #74786D);',
      '}',
      ':where(#paintMixerModal .paint-mixer__section) {',
      '  display: flex;',
      '  flex-direction: column;',
      '  gap: 8px;',
      '  min-width: 0;',
      '}',
      ':where(#paintMixerModal .paint-mixer__section-label) {',
      '  margin: 0;',
      '  font-size: 0.78rem;',
      '  font-weight: 800;',
      '  letter-spacing: 0.02em;',
      '  color: var(--text-secondary, #74786D);',
      '}',
      ':where(#paintMixerModal .paint-mixer__pigments) {',
      '  display: grid;',
      '  grid-template-columns: repeat(4, minmax(0, 1fr));',
      '  gap: 8px;',
      '  width: 100%;',
      '}',
      ':where(#paintMixerModal .paint-mixer__pigment) {',
      '  min-width: 48px;',
      '  min-height: 54px;',
      '  width: 100%;',
      '  display: flex;',
      '  flex-direction: column;',
      '  align-items: center;',
      '  justify-content: center;',
      '  gap: 4px;',
      '  padding: 6px 4px;',
      '  border-radius: 16px;',
      '  border: 1.5px solid var(--border-light, rgba(61, 58, 53, 0.1));',
      '  background: var(--bg-primary, #FAF7F2);',
      '  color: var(--text-primary, #41473F);',
      '  font-family: inherit;',
      '  font-size: 0.72rem;',
      '  font-weight: 700;',
      '  line-height: 1.15;',
      '  cursor: pointer;',
      '  transition: transform 120ms ease, border-color 140ms ease, box-shadow 140ms ease;',
      '}',
      ':where(#paintMixerModal .paint-mixer__pigment:hover) {',
      '  border-color: var(--accent-ink, #51775F);',
      '  box-shadow: 0 3px 10px rgba(30, 28, 24, 0.08);',
      '}',
      ':where(#paintMixerModal .paint-mixer__pigment:active) {',
      '  transform: scale(0.94);',
      '}',
      ':where(#paintMixerModal .paint-mixer__blob) {',
      '  width: 28px;',
      '  height: 24px;',
      '  border-radius: 54% 46% 52% 48% / 58% 54% 46% 42%;',
      '  background: var(--pigment, #FFD12A);',
      '  box-shadow: inset -2px -3px 5px rgba(0, 0, 0, 0.16), inset 3px 3px 4px rgba(255, 255, 255, 0.45), 0 1px 3px rgba(0, 0, 0, 0.12);',
      '  border: 1px solid rgba(61, 58, 53, 0.18);',
      '  pointer-events: none;',
      '  flex-shrink: 0;',
      '}',
      ':where(#paintMixerModal .paint-mixer__pigment-name) {',
      '  max-width: 100%;',
      '  overflow: hidden;',
      '  text-overflow: ellipsis;',
      '  white-space: nowrap;',
      '  pointer-events: none;',
      '}',
      ':where(#paintMixerSaved) {',
      '  display: flex;',
      '  align-items: center;',
      '  flex-wrap: wrap;',
      '  gap: 8px;',
      '  min-height: 44px;',
      '}',
      ':where(#paintMixerSaved .paint-mixer__saved-empty) {',
      '  margin: 0;',
      '  font-size: 0.78rem;',
      '  color: var(--text-secondary, #74786D);',
      '}',
      ':where(#paintMixerSaved .paint-mixer__saved-btn) {',
      '  width: 46px;',
      '  height: 46px;',
      '  min-width: 44px;',
      '  min-height: 44px;',
      '  padding: 4px;',
      '  display: inline-flex;',
      '  align-items: center;',
      '  justify-content: center;',
      '  border-radius: 50%;',
      '  border: 1.5px solid var(--border-medium, rgba(61, 58, 53, 0.16));',
      '  background: var(--bg-primary, #FAF7F2);',
      '  cursor: pointer;',
      '  transition: transform 120ms ease, border-color 140ms ease;',
      '}',
      ':where(#paintMixerSaved .paint-mixer__saved-btn:hover) {',
      '  border-color: var(--accent-ink, #51775F);',
      '  transform: translateY(-1px);',
      '}',
      ':where(#paintMixerSaved .paint-mixer__saved-btn:active) {',
      '  transform: scale(0.93);',
      '}',
      ':where(#paintMixerSaved .paint-mixer__saved-splat) {',
      '  width: 32px;',
      '  height: 32px;',
      '  border-radius: 58% 42% 48% 52% / 46% 56% 44% 54%;',
      '  background: var(--saved-hex, #FFFFFF);',
      '  border: 1px solid rgba(61, 58, 53, 0.18);',
      '  box-shadow: inset 2px 2px 4px rgba(255, 255, 255, 0.45), inset -2px -2px 4px rgba(0, 0, 0, 0.14);',
      '  pointer-events: none;',
      '}',
      ':where(#paintMixerModal .paint-mixer__footer) {',
      '  display: flex;',
      '  flex-wrap: wrap;',
      '  align-items: center;',
      '  gap: 8px;',
      '  padding: 12px 0 0;',
      '  margin-top: 2px;',
      '  border-top: 1px solid var(--border-light, rgba(61, 58, 53, 0.1));',
      '  grid-column: 1 / -1;',
      '  flex-shrink: 0;',
      '}',
      ':where(#paintMixerModal .paint-mixer__action-btn) {',
      '  min-width: 44px;',
      '  min-height: 44px;',
      '  flex: 1 1 112px;',
      '  display: inline-flex;',
      '  align-items: center;',
      '  justify-content: center;',
      '  gap: 6px;',
      '  padding: 8px 12px;',
      '  border-radius: 14px;',
      '  border: 1.5px solid var(--border-medium, rgba(61, 58, 53, 0.16));',
      '  background: var(--bg-secondary, #F3EDE4);',
      '  color: var(--text-primary, #41473F);',
      '  font-family: inherit;',
      '  font-size: 0.85rem;',
      '  font-weight: 800;',
      '  line-height: 1.2;',
      '  text-align: center;',
      '  cursor: pointer;',
      '  transition: transform 120ms ease, background-color 140ms ease, border-color 140ms ease;',
      '}',
      ':where(#paintMixerModal .paint-mixer__action-btn:hover) {',
      '  border-color: var(--accent-ink, #51775F);',
      '}',
      ':where(#paintMixerModal .paint-mixer__action-btn:active) {',
      '  transform: scale(0.96);',
      '}',
      ':where(#paintMixerApplyBtn) {',
      '  background: var(--accent-ink, #51775F);',
      '  border-color: var(--accent-ink, #51775F);',
      '  color: #FFFFFF;',
      '}',
      ':where(#paintMixerApplyBtn:hover) {',
      '  filter: brightness(1.06);',
      '}',
      ':where(#paintMixerModal button:focus-visible) {',
      '  outline: 3px solid var(--focus-ring, #4A7FC9);',
      '  outline-offset: 2px;',
      '}',
      '@media (max-width: 420px) {',
      '  :where(#paintMixerModal) {',
      '    padding: 0;',
      '    align-items: flex-end;',
      '  }',
      '  :where(#paintMixerModal .paint-mixer__dialog) {',
      '    max-width: 100%;',
      '    max-height: 90dvh;',
      '    border-radius: 22px 22px 0 0;',
      '  }',
      '  :where(#paintMixerModal .paint-mixer__header) {',
      '    padding: 16px 14px 10px;',
      '  }',
      '  :where(#paintMixerModal .paint-mixer__body) {',
      '    padding: 10px 12px 12px;',
      '    gap: 10px;',
      '  }',
      '  :where(#paintPuddleCanvas) {',
      '    height: 92px;',
      '  }',
      '  :where(#paintMixerModal .paint-mixer__pigments) {',
      '    gap: 6px;',
      '  }',
      '  :where(#paintMixerModal .paint-mixer__pigment) {',
      '    min-width: 48px;',
      '    min-height: 48px;',
      '    padding: 4px 2px;',
      '  }',
      '  :where(#paintMixerModal .paint-mixer__footer) {',
      '    padding: 10px 0 0;',
      '    gap: 8px;',
      '  }',
      '  :where(#paintMixerModal .paint-mixer__action-btn) {',
      '    flex: 1 1 118px;',
      '    font-size: 0.8rem;',
      '    padding: 8px 8px;',
      '  }',
      '  :where(#paintMixerApplyBtn) {',
      '    flex: 1 0 100%;',
      '    min-height: 46px;',
      '    font-size: 0.9rem;',
      '  }',
      '}',
      '@media (max-height: 500px) and (min-width: 520px) {',
      '  :where(#paintMixerModal) {',
      '    padding: 4px 8px;',
      '    align-items: center;',
      '  }',
      '  :where(#paintMixerModal .paint-mixer__dialog) {',
      '    max-height: 94dvh;',
      '    max-width: 580px;',
      '    border-radius: 18px;',
      '  }',
      '  :where(#paintMixerModal .paint-mixer__header) {',
      '    padding: 14px 14px 8px;',
      '  }',
      '  :where(#paintMixerModal .paint-mixer__body) {',
      '    display: grid;',
      '    grid-template-columns: minmax(0, 1fr) minmax(0, 1.15fr);',
      '    gap: 10px 12px;',
      '    align-items: start;',
      '    padding: 10px 14px 12px;',
      '  }',
      '  :where(#paintPuddleCanvas) {',
      '    height: 82px;',
      '  }',
      '  :where(#paintMixerModal .paint-mixer__swirl-hint) {',
      '    display: none;',
      '  }',
      '  :where(#paintMixerModal .paint-mixer__pigments) {',
      '    gap: 6px;',
      '  }',
      '  :where(#paintMixerModal .paint-mixer__pigment) {',
      '    min-width: 48px;',
      '    min-height: 48px;',
      '    padding: 4px 2px;',
      '  }',
      '  :where(#paintMixerModal .paint-mixer__blob) {',
      '    width: 24px;',
      '    height: 20px;',
      '  }',
      '  :where(#paintMixerModal .paint-mixer__footer) {',
      '    flex-wrap: nowrap;',
      '    padding: 8px 0 0;',
      '    gap: 8px;',
      '  }',
      '  :where(#paintMixerModal .paint-mixer__action-btn) {',
      '    flex: 1 1 0;',
      '    font-size: 0.8rem;',
      '    padding: 6px 8px;',
      '  }',
      '}'
    ].join('\n');

    document.head.appendChild(style);
  }

  // ── Puddle Canvas Rendering & Finger-Swirl ───────────────────────────────

  function drawOrganicPuddlePath(ctx, cx, cy, rx, ry) {
    ctx.beginPath();
    const steps = 48;
    for (let i = 0; i <= steps; i++) {
      const a = (i / steps) * Math.PI * 2;
      const wobble = 1 + 0.055 * Math.sin(a * 3 + 0.6) + 0.035 * Math.cos(a * 5 - 0.4);
      const px = cx + Math.cos(a) * rx * wobble;
      const py = cy + Math.sin(a) * ry * wobble;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
  }

  function renderPuddleCanvas() {
    if (!canvasEl) return;
    let ctx = null;
    try {
      ctx = canvasEl.getContext('2d');
    } catch (err) {
      return;
    }
    if (!ctx) return;

    const rect = canvasEl.getBoundingClientRect ? canvasEl.getBoundingClientRect() : null;
    const cssW = (rect && rect.width > 20) ? Math.round(rect.width) : 280;
    const cssH = (rect && rect.height > 20) ? Math.round(rect.height) : 132;
    const dpr = Math.min((typeof window !== 'undefined' && window.devicePixelRatio) || 1, 2);

    const targetW = Math.round(cssW * dpr);
    const targetH = Math.round(cssH * dpr);
    if (canvasEl.width !== targetW || canvasEl.height !== targetH) {
      canvasEl.width = targetW;
      canvasEl.height = targetH;
    }

    ctx.save();
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, cssW, cssH);

    // Ceramic dish inner backdrop
    const dishGrad = ctx.createRadialGradient(
      cssW * 0.45,
      cssH * 0.35,
      Math.min(cssW, cssH) * 0.08,
      cssW * 0.5,
      cssH * 0.5,
      Math.max(cssW, cssH) * 0.65
    );
    dishGrad.addColorStop(0, '#FDFBF7');
    dishGrad.addColorStop(1, '#EBE4D8');
    ctx.fillStyle = dishGrad;
    ctx.fillRect(0, 0, cssW, cssH);

    const cx = cssW / 2;
    const cy = cssH / 2;
    const rx = Math.max(24, cssW * 0.42);
    const ry = Math.max(20, cssH * 0.4);

    // Subtle ceramic shadow under puddle
    ctx.save();
    drawOrganicPuddlePath(ctx, cx, cy + 3, rx, ry);
    ctx.fillStyle = 'rgba(42, 37, 30, 0.14)';
    ctx.fill();
    ctx.restore();

    // Organic wet paint puddle
    ctx.save();
    drawOrganicPuddlePath(ctx, cx, cy, rx, ry);
    ctx.fillStyle = currentColor;
    ctx.fill();

    // Clip marbled swirl ribbons to the organic paint puddle
    ctx.clip();

    if (swirls.length > 0) {
      for (let i = 0; i < swirls.length; i++) {
        const s = swirls[i];
        const pts = s.points;
        if (!pts || pts.length < 2) continue;

        ctx.beginPath();
        ctx.moveTo(pts[0].x * cssW, pts[0].y * cssH);
        for (let j = 1; j < pts.length - 1; j++) {
          const midX = ((pts[j].x + pts[j + 1].x) * 0.5) * cssW;
          const midY = ((pts[j].y + pts[j + 1].y) * 0.5) * cssH;
          ctx.quadraticCurveTo(pts[j].x * cssW, pts[j].y * cssH, midX, midY);
        }
        const last = pts[pts.length - 1];
        ctx.lineTo(last.x * cssW, last.y * cssH);

        ctx.strokeStyle = s.color;
        ctx.globalAlpha = s.alpha;
        ctx.lineWidth = s.width;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.stroke();

        // Glossy specular thread along the swirl ribbon
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.32)';
        ctx.globalAlpha = s.alpha * 0.5;
        ctx.lineWidth = Math.max(2, s.width * 0.25);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }

    // Wet paint sheen highlight near top-left of puddle
    const sheenGrad = ctx.createRadialGradient(
      cx - rx * 0.34,
      cy - ry * 0.36,
      2,
      cx - rx * 0.3,
      cy - ry * 0.32,
      Math.max(rx, ry) * 0.55
    );
    sheenGrad.addColorStop(0, 'rgba(255, 255, 255, 0.48)');
    sheenGrad.addColorStop(0.5, 'rgba(255, 255, 255, 0.14)');
    sheenGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = sheenGrad;
    ctx.fillRect(0, 0, cssW, cssH);
    ctx.restore();

    // Puddle rim definition (especially helpful for Cloud White)
    ctx.save();
    drawOrganicPuddlePath(ctx, cx, cy, rx, ry);
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = isLightColor(currentColor)
      ? 'rgba(61, 58, 53, 0.22)'
      : 'rgba(255, 255, 255, 0.28)';
    ctx.stroke();
    ctx.restore();

    ctx.restore();
  }

  function addDropSplashSwirl(pigmentHex) {
    const angle = (drops.length * 1.9 + 0.4) % (Math.PI * 2);
    const pts = [];
    const count = 8;
    for (let i = 0; i < count; i++) {
      const t = i / (count - 1);
      const a = angle + t * 2.1;
      const rad = 0.06 + t * 0.2;
      pts.push({
        x: 0.5 + Math.cos(a) * rad,
        y: 0.5 + Math.sin(a) * rad * 0.85
      });
    }
    swirls.push({
      color: pigmentHex,
      alpha: 0.34,
      width: 11,
      points: pts
    });
    if (swirls.length > MAX_SWIRLS) {
      swirls = swirls.slice(swirls.length - MAX_SWIRLS);
    }
  }

  function pickSwirlColor() {
    if (drops.length >= 2) {
      const idx = swirls.length % 2 === 0 ? drops.length - 1 : drops.length - 2;
      return drops[idx].hex;
    }
    if (drops.length === 1) {
      return isLightColor(drops[0].hex) ? '#D8D2C6' : '#FFFFFF';
    }
    return '#E6DFD3';
  }

  function canvasEventPoint(event) {
    if (!canvasEl || !canvasEl.getBoundingClientRect) return { x: 0.5, y: 0.5 };
    const rect = canvasEl.getBoundingClientRect();
    if (!rect || rect.width <= 0 || rect.height <= 0) return { x: 0.5, y: 0.5 };
    return {
      x: clamp((event.clientX - rect.left) / rect.width, 0.05, 0.95),
      y: clamp((event.clientY - rect.top) / rect.height, 0.05, 0.95)
    };
  }

  function handleCanvasPointerDown(event) {
    if (!canvasEl) return;
    activePointerId = event.pointerId;
    try {
      if (typeof canvasEl.setPointerCapture === 'function' && event.pointerId != null) {
        canvasEl.setPointerCapture(event.pointerId);
      }
    } catch (err) {
      // Ignore synthetic events without active pointer
    }

    const pt = canvasEventPoint(event);
    activeSwirl = {
      color: pickSwirlColor(),
      alpha: 0.44,
      width: 13,
      points: [pt]
    };
    swirls.push(activeSwirl);
    if (swirls.length > MAX_SWIRLS) {
      swirls = swirls.slice(swirls.length - MAX_SWIRLS);
    }
    playGentleClick(true);
    renderPuddleCanvas();
  }

  function handleCanvasPointerMove(event) {
    if (!activeSwirl) return;
    if (activePointerId != null && event.pointerId != null && event.pointerId !== activePointerId) {
      return;
    }
    const pt = canvasEventPoint(event);
    const pts = activeSwirl.points;
    const prev = pts[pts.length - 1];
    const distSq = (pt.x - prev.x) * (pt.x - prev.x) + (pt.y - prev.y) * (pt.y - prev.y);
    if (distSq < 0.00025) return;

    pts.push(pt);
    if (pts.length > MAX_SWIRL_POINTS) {
      pts.shift();
    }
    playGentleClick(true);
    renderPuddleCanvas();
  }

  function handleCanvasPointerEnd(event) {
    if (activePointerId != null && event && event.pointerId != null && event.pointerId !== activePointerId) {
      return;
    }
    try {
      if (canvasEl && typeof canvasEl.releasePointerCapture === 'function' && activePointerId != null) {
        canvasEl.releasePointerCapture(activePointerId);
      }
    } catch (err) {
      // Ignore if capture already released
    }
    activeSwirl = null;
    activePointerId = null;
  }

  // ── UI Rendering & Updates ───────────────────────────────────────────────

  function updatePuddleUI() {
    if (colorNameEl) {
      colorNameEl.textContent = describeColorName(currentColor);
    }
    if (colorHexEl) {
      colorHexEl.textContent = currentColor;
    }
    if (sourceWellAEl && sourceWellBEl && sourcePlusEl) {
      if (drops.length === 0) {
        sourceWellAEl.style.background = '#FFFFFF';
        sourceWellBEl.style.background = 'transparent';
        sourceWellBEl.style.opacity = '0.35';
        sourcePlusEl.style.opacity = '0.35';
      } else if (drops.length === 1) {
        sourceWellAEl.style.background = drops[0].hex;
        sourceWellBEl.style.background = 'transparent';
        sourceWellBEl.style.opacity = '0.35';
        sourcePlusEl.style.opacity = '0.35';
      } else {
        sourceWellAEl.style.background = drops[drops.length - 2].hex;
        sourceWellBEl.style.background = drops[drops.length - 1].hex;
        sourceWellBEl.style.opacity = '1';
        sourcePlusEl.style.opacity = '1';
      }
    }
    if (swirlHintEl) {
      swirlHintEl.textContent = drops.length >= 2
        ? 'Drag in the bowl to swirl your paint, or tap more colors.'
        : 'Tap any paint blobs below to mix in the bowl.';
    }
    renderPuddleCanvas();
  }

  function renderSavedMixes() {
    if (!savedContainerEl) return;
    savedContainerEl.innerHTML = '';

    if (savedMixes.length === 0) {
      const hint = document.createElement('p');
      hint.className = 'paint-mixer__saved-empty';
      hint.textContent = 'Colors you use will appear here as quick paint splats.';
      savedContainerEl.appendChild(hint);
      return;
    }

    for (let i = 0; i < savedMixes.length; i++) {
      const hex = savedMixes[i];
      const name = describeColorName(hex);
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'paint-mixer__saved-btn';
      btn.dataset.savedColor = hex;
      btn.setAttribute('aria-label', 'Load saved paint mix ' + name + ' ' + hex);

      const splat = document.createElement('span');
      splat.className = 'paint-mixer__saved-splat';
      splat.setAttribute('aria-hidden', 'true');
      splat.style.setProperty('--saved-hex', hex);
      btn.appendChild(splat);

      btn.addEventListener('click', function () {
        loadColorIntoPuddle(hex);
        playGentleClick(false);
      });

      savedContainerEl.appendChild(btn);
    }
  }

  function loadColorIntoPuddle(hex) {
    const norm = normalizeHex(hex);
    if (!norm) return;
    drops = [{ hex: norm, weight: 1 }];
    currentColor = norm;
    swirls = [];
    updatePuddleUI();
  }

  // ── Modal Construction & Events ──────────────────────────────────────────

  function buildModalDOM() {
    if (typeof document === 'undefined' || !document.body) return;
    const existing = document.getElementById(MODAL_ID);
    if (existing) {
      modalEl = existing;
      dialogEl = existing.querySelector('.paint-mixer__dialog');
      closeBtnEl = document.getElementById('paintMixerClose');
      canvasEl = document.getElementById('paintPuddleCanvas');
      colorNameEl = document.getElementById('paintMixerColorName');
      colorHexEl = document.getElementById('paintMixerColorHex');
      sourceWellAEl = existing.querySelector('[data-source-well="a"]');
      sourceWellBEl = existing.querySelector('[data-source-well="b"]');
      sourcePlusEl = existing.querySelector('.paint-mixer__source-plus');
      swirlHintEl = existing.querySelector('.paint-mixer__swirl-hint');
      savedContainerEl = document.getElementById('paintMixerSaved');
      resetBtnEl = document.getElementById('paintMixerResetBtn');
      nativeBtnEl = document.getElementById('paintMixerNativeBtn');
      applyBtnEl = document.getElementById('paintMixerApplyBtn');
      return;
    }

    modalEl = document.createElement('div');
    modalEl.id = MODAL_ID;
    modalEl.className = 'modal-overlay paint-mixer-overlay';
    modalEl.setAttribute('role', 'dialog');
    modalEl.setAttribute('aria-modal', 'true');
    modalEl.setAttribute('aria-labelledby', 'paintMixerTitle');
    modalEl.setAttribute('aria-hidden', 'true');

    dialogEl = document.createElement('div');
    dialogEl.className = 'modal paint-mixer__dialog';

    // Header
    const header = document.createElement('div');
    header.className = 'paint-mixer__header';

    const title = document.createElement('h2');
    title.id = 'paintMixerTitle';
    title.className = 'modal__title';
    title.textContent = 'Paint Puddle Mixer';

    closeBtnEl = document.createElement('button');
    closeBtnEl.type = 'button';
    closeBtnEl.id = 'paintMixerClose';
    closeBtnEl.className = 'paint-mixer__close';
    closeBtnEl.setAttribute('aria-label', 'Close color mixer');
    closeBtnEl.innerHTML =
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true" focusable="false">' +
      '<path d="M6 6l12 12M18 6L6 18"/>' +
      '</svg>';

    header.appendChild(title);
    header.appendChild(closeBtnEl);

    // Body
    const body = document.createElement('div');
    body.className = 'paint-mixer__body';

    // Stage column: ceramic puddle + live readout + saved mixes
    const stage = document.createElement('div');
    stage.className = 'paint-mixer__stage';

    const bowl = document.createElement('div');
    bowl.className = 'paint-mixer__bowl';

    canvasEl = document.createElement('canvas');
    canvasEl.id = 'paintPuddleCanvas';
    canvasEl.className = 'paint-mixer__canvas';
    canvasEl.width = 280;
    canvasEl.height = 132;
    canvasEl.setAttribute('aria-hidden', 'true');
    bowl.appendChild(canvasEl);

    const readout = document.createElement('div');
    readout.className = 'paint-mixer__readout';
    readout.setAttribute('aria-live', 'polite');

    const meta = document.createElement('div');
    meta.className = 'paint-mixer__meta';

    colorNameEl = document.createElement('span');
    colorNameEl.id = 'paintMixerColorName';
    colorNameEl.textContent = 'Cloud White';

    colorHexEl = document.createElement('span');
    colorHexEl.id = 'paintMixerColorHex';
    colorHexEl.textContent = '#FFFFFF';

    meta.appendChild(colorNameEl);
    meta.appendChild(colorHexEl);

    const sources = document.createElement('div');
    sources.className = 'paint-mixer__sources';
    sources.setAttribute('aria-hidden', 'true');

    sourceWellAEl = document.createElement('span');
    sourceWellAEl.className = 'paint-mixer__source-well';
    sourceWellAEl.setAttribute('data-source-well', 'a');

    sourcePlusEl = document.createElement('span');
    sourcePlusEl.className = 'paint-mixer__source-plus';
    sourcePlusEl.textContent = '+';

    sourceWellBEl = document.createElement('span');
    sourceWellBEl.className = 'paint-mixer__source-well';
    sourceWellBEl.setAttribute('data-source-well', 'b');

    sources.appendChild(sourceWellAEl);
    sources.appendChild(sourcePlusEl);
    sources.appendChild(sourceWellBEl);

    readout.appendChild(meta);
    readout.appendChild(sources);

    swirlHintEl = document.createElement('p');
    swirlHintEl.className = 'paint-mixer__swirl-hint';
    swirlHintEl.textContent = 'Tap any paint blobs below to mix in the bowl.';

    const savedSection = document.createElement('div');
    savedSection.className = 'paint-mixer__section';

    const savedLabel = document.createElement('p');
    savedLabel.className = 'paint-mixer__section-label';
    savedLabel.textContent = 'Recent mixes';

    savedContainerEl = document.createElement('div');
    savedContainerEl.id = 'paintMixerSaved';

    savedSection.appendChild(savedLabel);
    savedSection.appendChild(savedContainerEl);

    stage.appendChild(bowl);
    stage.appendChild(readout);
    stage.appendChild(swirlHintEl);
    stage.appendChild(savedSection);

    // Pigment tubes column
    const pigmentSection = document.createElement('div');
    pigmentSection.className = 'paint-mixer__section';

    const pigmentLabel = document.createElement('p');
    pigmentLabel.className = 'paint-mixer__section-label';
    pigmentLabel.textContent = 'Tap paint to drop in';

    const pigmentGrid = document.createElement('div');
    pigmentGrid.className = 'paint-mixer__pigments';

    for (let i = 0; i < PIGMENTS.length; i++) {
      const p = PIGMENTS[i];
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'paint-mixer__pigment';
      btn.setAttribute('data-pigment', p.hex);
      btn.setAttribute('aria-label', 'Add ' + p.name + ' paint');

      const blob = document.createElement('span');
      blob.className = 'paint-mixer__blob';
      blob.setAttribute('aria-hidden', 'true');
      blob.style.setProperty('--pigment', p.hex);

      const labelSpan = document.createElement('span');
      labelSpan.className = 'paint-mixer__pigment-name';
      labelSpan.setAttribute('aria-hidden', 'true');
      labelSpan.textContent = p.shortName;

      btn.appendChild(blob);
      btn.appendChild(labelSpan);

      btn.addEventListener('click', function () {
        addPigment(p.hex, 1);
        playGentleClick(false);
      });

      pigmentGrid.appendChild(btn);
    }

    pigmentSection.appendChild(pigmentLabel);
    pigmentSection.appendChild(pigmentGrid);

    body.appendChild(stage);
    body.appendChild(pigmentSection);

    // Footer actions
    const footer = document.createElement('div');
    footer.className = 'paint-mixer__footer';

    resetBtnEl = document.createElement('button');
    resetBtnEl.type = 'button';
    resetBtnEl.id = 'paintMixerResetBtn';
    resetBtnEl.className = 'paint-mixer__action-btn';
    resetBtnEl.textContent = 'Clean puddle';

    nativeBtnEl = document.createElement('button');
    nativeBtnEl.type = 'button';
    nativeBtnEl.id = 'paintMixerNativeBtn';
    nativeBtnEl.className = 'paint-mixer__action-btn';
    nativeBtnEl.textContent = 'Exact color wheel';

    applyBtnEl = document.createElement('button');
    applyBtnEl.type = 'button';
    applyBtnEl.id = 'paintMixerApplyBtn';
    applyBtnEl.className = 'paint-mixer__action-btn';
    applyBtnEl.textContent = 'Use this color';

    footer.appendChild(resetBtnEl);
    footer.appendChild(nativeBtnEl);
    footer.appendChild(applyBtnEl);

    body.appendChild(footer);
    dialogEl.appendChild(header);
    dialogEl.appendChild(body);
    modalEl.appendChild(dialogEl);
    document.body.appendChild(modalEl);

    bindModalEvents();
  }

  function bindModalEvents() {
    if (closeBtnEl) {
      closeBtnEl.addEventListener('click', function () {
        playGentleClick(false);
        close();
      });
    }

    if (modalEl) {
      modalEl.addEventListener('click', function (event) {
        if (event.target === modalEl) {
          close();
        }
      });
    }

    if (resetBtnEl) {
      resetBtnEl.addEventListener('click', function () {
        resetPuddle();
        playGentleClick(false);
      });
    }

    if (nativeBtnEl) {
      nativeBtnEl.addEventListener('click', function () {
        playGentleClick(false);
        close();
        const picker = document.getElementById('colorPicker');
        if (picker && typeof picker.click === 'function') {
          picker.click();
        }
      });
    }

    if (applyBtnEl) {
      applyBtnEl.addEventListener('click', function () {
        const chosen = currentColor;
        const cb = activeOnCommit;
        recordSavedMix(chosen);
        playGentleClick(false);
        close();
        if (typeof cb === 'function') {
          try {
            cb(chosen);
          } catch (err) {
            // Do not leave modal stuck if consumer callback throws
          }
        }
      });
    }

    if (canvasEl) {
      canvasEl.addEventListener('pointerdown', handleCanvasPointerDown);
      canvasEl.addEventListener('pointermove', handleCanvasPointerMove);
      canvasEl.addEventListener('pointerup', handleCanvasPointerEnd);
      canvasEl.addEventListener('pointercancel', handleCanvasPointerEnd);
    }

    if (!keydownBound && typeof document !== 'undefined') {
      keydownBound = true;
      document.addEventListener('keydown', handleDocumentKeydown);
    }
  }

  function handleDocumentKeydown(event) {
    if (!openState) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      close();
      return;
    }
    if (event.key === 'Tab' && modalEl) {
      const focusables = modalEl.querySelectorAll(
        'button:not([disabled]), [href], input:not([disabled]), [tabindex]:not([tabindex="-1"])'
      );
      if (!focusables.length) return;
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      if (event.shiftKey) {
        if (document.activeElement === first || !modalEl.contains(document.activeElement)) {
          event.preventDefault();
          last.focus();
        }
      } else if (document.activeElement === last || !modalEl.contains(document.activeElement)) {
        event.preventDefault();
        first.focus();
      }
    }
  }

  // ── Public API ───────────────────────────────────────────────────────────

  function init() {
    if (typeof document === 'undefined') return;
    injectFallbackStyles();
    if (initialized && modalEl && document.body && document.body.contains(modalEl)) {
      return;
    }
    const loaded = loadSavedMixes();
    if (loaded !== null) {
      savedMixes = loaded;
    }
    buildModalDOM();
    renderSavedMixes();
    updatePuddleUI();
    initialized = true;
  }

  function open(initialColor, onCommit) {
    init();
    const loaded = loadSavedMixes();
    if (loaded !== null) {
      savedMixes = loaded;
      renderSavedMixes();
    }
    if (typeof document !== 'undefined' && document.activeElement) {
      if (!modalEl || !modalEl.contains(document.activeElement)) {
        previousFocusEl = document.activeElement;
      }
    }

    activeOnCommit = typeof onCommit === 'function' ? onCommit : null;

    const seeded = normalizeHex(initialColor);
    if (seeded) {
      loadColorIntoPuddle(seeded);
    } else {
      updatePuddleUI();
    }

    if (modalEl) {
      modalEl.classList.add('visible');
      modalEl.setAttribute('aria-hidden', 'false');
    }
    openState = true;

    renderPuddleCanvas();
    if (typeof window !== 'undefined' && typeof window.requestAnimationFrame === 'function') {
      window.requestAnimationFrame(renderPuddleCanvas);
    }

    if (modalEl) {
      const focusTarget = modalEl.querySelector('.paint-mixer__pigment') || closeBtnEl;
      if (focusTarget && typeof focusTarget.focus === 'function') {
        try {
          focusTarget.focus({ preventScroll: true });
        } catch (err) {
          focusTarget.focus();
        }
      }
    }
  }

  function close() {
    handleCanvasPointerEnd();
    openState = false;
    if (modalEl) {
      modalEl.classList.remove('visible');
      modalEl.setAttribute('aria-hidden', 'true');
    }

    const restore = previousFocusEl;
    previousFocusEl = null;
    if (
      restore &&
      typeof restore.focus === 'function' &&
      (typeof document === 'undefined' || !document.body || document.body.contains(restore))
    ) {
      try {
        restore.focus({ preventScroll: true });
      } catch (err) {
        try {
          restore.focus();
        } catch (innerErr) {
          // Focus restore is best-effort
        }
      }
    }
  }

  function isOpen() {
    return openState;
  }

  function addPigment(hex, weight) {
    const norm = normalizeHex(hex);
    if (!norm) return currentColor;
    const w = (typeof weight === 'number' && isFinite(weight) && weight > 0) ? weight : 1;
    drops.push({ hex: norm, weight: w });
    currentColor = mixDropsRYB(drops);
    if (drops.length > 1) {
      addDropSplashSwirl(norm);
    } else {
      swirls = [];
    }
    updatePuddleUI();
    return currentColor;
  }

  function resetPuddle() {
    drops = [];
    currentColor = '#FFFFFF';
    swirls = [];
    updatePuddleUI();
    return currentColor;
  }

  function getMixedColor() {
    return currentColor;
  }

  function getSavedMixes() {
    return savedMixes.slice();
  }

  // Auto-init idempotently when DOM is ready
  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', init, { once: true });
    } else {
      init();
    }
  }

  return {
    init: init,
    open: open,
    close: close,
    isOpen: isOpen,
    mixRYB: mixRYB,
    addPigment: addPigment,
    resetPuddle: resetPuddle,
    getMixedColor: getMixedColor,
    getSavedMixes: getSavedMixes
  };
})();
