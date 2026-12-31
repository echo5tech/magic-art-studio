/**
 * Starter Cards — Blank-paper invitation cards (Free draw, Color, Idea + Tap-to-Hear, Garden)
 * Enhances #paperInvitation with accessible one-tap starting paths and offline speech.
 */
window.StarterCards = (function () {
  'use strict';

  const DEFAULT_IDEA_TEXT = 'Need an idea?';
  const DEFAULT_IDEA_EMOJI = '💡';
  const FALLBACK_STYLE_ID = 'starter-cards-fallback-css';

  /* === SVG_ILLUSTRATIONS_START === */
  const FREE_DRAW_SVG = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 80 64" class="starter-svg" aria-hidden="true" focusable="false">' +
    '<path d="M9 48c5-17 15-16 19-2 4 12 13 11 18-5" fill="none" stroke="#D6CBEA" stroke-width="6.5" stroke-linecap="round"/>' +
    '<path d="M12 52c6-12 13-11 17 0 4 9 11 8 16-6" fill="none" stroke="#EFA59A" stroke-width="3.2" stroke-linecap="round"/>' +
    '<g transform="translate(57 25) rotate(36)">' +
      '<rect x="-3.5" y="-20" width="7" height="22" rx="3.5" fill="#C29A76"/>' +
      '<rect x="-4" y="0" width="8" height="6" rx="1.5" fill="#B3C3C2"/>' +
      '<path d="M-4 6h8c1 5-1 10-4 13-3-3-5-8-4-13Z" fill="#9D95CF"/>' +
    '</g>' +
    '<path d="m20 18 2-6 2 6 6 2-6 2-2 6-2-6-6-2Z" fill="#E9C764"/>' +
    '<path d="m68 44 1.5-4.5L71 44l4.5 1.5L71 47l-1.5 4.5L68 47l-4.5-1.5Z" fill="#88B6A0"/>' +
    '</svg>';

  const FALLBACK_COLOR_SVG = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 80 64" class="starter-svg" aria-hidden="true" focusable="false">' +
    '<rect x="14" y="6" width="52" height="52" rx="6" fill="#FFFFFF" stroke="#5A6256" stroke-width="2"/>' +
    '<path d="M40 31c-6-13-20-13-19-2 1 6 7 8 19 6m0-4c6-13 20-13 19-2-1 6-7 8-19 6" fill="none" stroke="#5A6256" stroke-width="2" stroke-linejoin="round"/>' +
    '<path d="M40 35c-11 2-15 11-9 14 5 3 9-2 9-9m0-5c11 2 15 11 9 14-5 3-9-2-9-9" fill="none" stroke="#5A6256" stroke-width="2" stroke-linejoin="round"/>' +
    '<circle cx="29" cy="27" r="3" fill="none" stroke="#5A6256" stroke-width="1.8"/>' +
    '<circle cx="51" cy="27" r="3" fill="none" stroke="#5A6256" stroke-width="1.8"/>' +
    '<rect x="38" y="24" width="4" height="20" rx="2" fill="#FAF8F4" stroke="#5A6256" stroke-width="2"/>' +
    '<path d="M39 24c-2-5-5-6-6-5m8 5c2-5 5-6 6-5" fill="none" stroke="#5A6256" stroke-width="1.8" stroke-linecap="round"/>' +
    '</svg>';

  const DEFAULT_IDEA_SVG = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 80 64" class="starter-svg" aria-hidden="true" focusable="false">' +
    '<circle cx="40" cy="28" r="21" fill="#F9EAC0" opacity="0.65"/>' +
    '<path d="M40 4v5" stroke="#E9C764" stroke-width="3" stroke-linecap="round"/>' +
    '<path d="m21 11 4 4m34-4-4 4" stroke="#EFA59A" stroke-width="3" stroke-linecap="round"/>' +
    '<path d="M13 28h5m44 0h5" stroke="#88B6A0" stroke-width="3" stroke-linecap="round"/>' +
    '<path d="M40 13a14 14 0 0 0-9 24.7c2 1.8 3 3.8 3 6.3h12c0-2.5 1-4.5 3-6.3A14 14 0 0 0 40 13Z" fill="#F4D679"/>' +
    '<path d="M33 21a8 8 0 0 1 6-3" fill="none" stroke="#FFFFFF" stroke-width="2.6" stroke-linecap="round" opacity="0.85"/>' +
    '<path d="M36 33c1.5 2.5 6.5 2.5 8 0" fill="none" stroke="#C29A76" stroke-width="2" stroke-linecap="round"/>' +
    '<rect x="34" y="44" width="12" height="7" rx="2.5" fill="#B3C3C2"/>' +
    '<path d="M36 51h8l-1.5 4.5a2 2 0 0 1-5 0Z" fill="#88B6A0"/>' +
    '<path d="m17 44 1.5-4.5L20 44l4.5 1.5L20 47l-1.5 4.5L17 47l-4.5-1.5Z" fill="#9D95CF"/>' +
    '<path d="m64 42 1.2-3.8L66.4 42l3.8 1.2-3.8 1.2-1.2 3.8-1.2-3.8-3.8-1.2Z" fill="#EFA59A"/>' +
    '</svg>';

  const IDEA_SCENES = [
    {
      id: 'giant-flower',
      emoji: '🌼',
      text: 'A flower taller than a house',
      svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 80 64" class="starter-svg" aria-hidden="true" focusable="false">' +
        '<circle cx="49" cy="25" r="21" fill="#E6F1F8"/>' +
        '<path d="M4 58q36-7 72 0v4H4Z" fill="#AAC6B0"/>' +
        '<rect x="13" y="42" width="18" height="15" rx="2" fill="#F7D7AE"/>' +
        '<path d="M10 43 22 33l12 10Z" fill="#EFA59A"/>' +
        '<rect x="19" y="49" width="5" height="8" rx="1.5" fill="#C29A76"/>' +
        '<rect x="15" y="45" width="3.5" height="3.5" rx="0.8" fill="#7BA9D2"/>' +
        '<path d="M51 56c-1-12 2-22 1-34" fill="none" stroke="#88B6A0" stroke-width="3.5" stroke-linecap="round"/>' +
        '<path d="M51 45c-8-4-11 1-9 5 3 2 7 0 9-5Zm1-7c8-4 11 1 9 5-3 2-7 0-9-5Z" fill="#88B6A0"/>' +
        '<ellipse cx="52" cy="20" rx="5.5" ry="13.5" fill="#FFFFFF"/>' +
        '<ellipse cx="52" cy="20" rx="5.5" ry="13.5" fill="#FFFFFF" transform="rotate(60 52 20)"/>' +
        '<ellipse cx="52" cy="20" rx="5.5" ry="13.5" fill="#FFFFFF" transform="rotate(120 52 20)"/>' +
        '<circle cx="52" cy="20" r="6.5" fill="#F4D679"/>' +
        '<circle cx="50" cy="19" r="1" fill="#6E6249"/><circle cx="54" cy="19" r="1" fill="#6E6249"/>' +
        '<path d="M50 22q2 2 4 0" fill="none" stroke="#6E6249" stroke-width="1.3" stroke-linecap="round"/>' +
        '</svg>'
    },
    {
      id: 'rainbow-cat',
      emoji: '🐱',
      text: 'A cat with a rainbow tail',
      svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 80 64" class="starter-svg" aria-hidden="true" focusable="false">' +
        '<path d="M40 46c14 1 23-6 22-19 0-4-4-5-6-2" fill="none" stroke="#EFA59A" stroke-width="3.2" stroke-linecap="round"/>' +
        '<path d="M41 49c15 1 26-7 25-21 0-5-5-6-7-2" fill="none" stroke="#F4D679" stroke-width="3.2" stroke-linecap="round"/>' +
        '<path d="M41 52c17 1 29-8 28-23 0-6-6-7-8-2" fill="none" stroke="#88B6A0" stroke-width="3.2" stroke-linecap="round"/>' +
        '<path d="M41 55c19 1 32-9 31-25 0-7-7-8-9-2" fill="none" stroke="#9D95CF" stroke-width="3.2" stroke-linecap="round"/>' +
        '<path d="M18 54c0-13 5-22 14-22s14 9 14 22c0 3-3 4-14 4s-14-1-14-4Z" fill="#EFB277"/>' +
        '<ellipse cx="32" cy="48" rx="7" ry="8" fill="#FAF8F4"/>' +
        '<path d="M21 24 19 11l10 7Zm22 0 2-13-10 7Z" fill="#EFB277"/>' +
        '<circle cx="32" cy="26" r="11.5" fill="#EFB277"/>' +
        '<circle cx="28" cy="25" r="1.5" fill="#6E6249"/><circle cx="36" cy="25" r="1.5" fill="#6E6249"/>' +
        '<path d="M30.5 28.5h3l-1.5 1.8Z" fill="#EFA59A"/>' +
        '<path d="M29 31q1.5 2 3 0 1.5 2 3 0M17 27l5 1m-5 3 5-1m25-3-5 1m5 3-5-1" fill="none" stroke="#6E6249" stroke-width="1.3" stroke-linecap="round"/>' +
        '</svg>'
    },
    {
      id: 'moon-rocket',
      emoji: '🚀',
      text: 'A rocket going to the moon',
      svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 80 64" class="starter-svg" aria-hidden="true" focusable="false">' +
        '<rect x="6" y="6" width="68" height="52" rx="14" fill="#ECE7F6"/>' +
        '<path d="M61 10a10 10 0 1 0 5 16 8.5 8.5 0 0 1-5-16Z" fill="#F4D679"/>' +
        '<path d="m20 17 1.5-4.5L23 17l4.5 1.5L23 20l-1.5 4.5L20 20l-4.5-1.5Z" fill="#F4D679"/>' +
        '<circle cx="57" cy="44" r="2" fill="#FFFFFF"/><circle cx="15" cy="34" r="1.5" fill="#FFFFFF"/>' +
        '<g transform="translate(32 36) rotate(42)">' +
          '<path d="M-5 12c0 7 5 11 5 11s5-4 5-11Z" fill="#F4D679"/>' +
          '<path d="M-2.5 12c0 4 2.5 7 2.5 7s2.5-3 2.5-7Z" fill="#EFA59A"/>' +
          '<path d="M-8 3-14 12h7Zm16 0 6 9h-7Z" fill="#EFA59A"/>' +
          '<path d="M0-17c6 5 9 13 8 29H-8c-1-16 2-24 8-29Z" fill="#FAF8F4"/>' +
          '<path d="M0-17c3.6 3 6 7 7.2 12H-7.2C-6-10-3.6-14 0-17Z" fill="#EFA59A"/>' +
          '<circle cx="0" cy="2" r="4" fill="#7BA9D2" stroke="#B6D4EC" stroke-width="1.8"/>' +
        '</g>' +
        '</svg>'
    },
    {
      id: 'silly-ice-cream',
      emoji: '🍦',
      text: 'The silliest ice cream ever',
      svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 80 64" class="starter-svg" aria-hidden="true" focusable="false">' +
        '<path d="M31 42h18l-7.5 17a1.7 1.7 0 0 1-3 0Z" fill="#EFB277"/>' +
        '<path d="M33.5 46h13m-10 4.5h7" stroke="#D7995D" stroke-width="1.6" stroke-linecap="round"/>' +
        '<circle cx="38" cy="37" r="10" fill="#88B6A0"/>' +
        '<circle cx="43" cy="26" r="9.5" fill="#F4D679"/>' +
        '<circle cx="38" cy="16" r="8.2" fill="#F0C2D9"/>' +
        '<circle cx="40" cy="7.5" r="3.2" fill="#E98283"/>' +
        '<path d="M40 4.5c2-1.8 4.5-1 5.5 1" fill="none" stroke="#88B6A0" stroke-width="1.5" stroke-linecap="round"/>' +
        '<circle cx="39.5" cy="25" r="3.2" fill="#FFFFFF"/><circle cx="46.5" cy="26" r="2.6" fill="#FFFFFF"/>' +
        '<circle cx="40.5" cy="25.5" r="1.4" fill="#6E6249"/><circle cx="46" cy="25.5" r="1.2" fill="#6E6249"/>' +
        '<path d="M39.5 30.5q3.5 3.5 7 0" fill="none" stroke="#6E6249" stroke-width="1.5" stroke-linecap="round"/>' +
        '<path d="m33 15 2.5-1.5M43 16l-2 2M33 36l3 1.5M43 39l-2 2" stroke="#9D95CF" stroke-width="2" stroke-linecap="round"/>' +
        '<path d="m37 19 2.5 1M37 40l2.5-1.5" stroke="#E98283" stroke-width="2" stroke-linecap="round"/>' +
        '</svg>'
    },
    {
      id: 'polka-fish',
      emoji: '🐟',
      text: 'A fish with polka dots',
      svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 80 64" class="starter-svg" aria-hidden="true" focusable="false">' +
        '<path d="M51 33 66 21c2 8 2 16 0 24Z" fill="#EFA59A"/>' +
        '<path d="M32 18c5-6 13-5 15 2Zm2 29c4 5 10 5 12-1Z" fill="#EFA59A"/>' +
        '<ellipse cx="36" cy="33" rx="20" ry="15" fill="#7BA9D2"/>' +
        '<circle cx="34" cy="27" r="3.4" fill="#F4D679"/>' +
        '<circle cx="43" cy="29" r="3" fill="#EFA59A"/>' +
        '<circle cx="38" cy="38" r="3.4" fill="#D6CBEA"/>' +
        '<circle cx="48" cy="36" r="2.6" fill="#C5DCAD"/>' +
        '<circle cx="24" cy="30" r="3.2" fill="#FFFFFF"/><circle cx="23.2" cy="30" r="1.6" fill="#6E6249"/>' +
        '<path d="M18 36c3 2.5 6 2.5 8 .5" fill="none" stroke="#6E6249" stroke-width="1.6" stroke-linecap="round"/>' +
        '<circle cx="11" cy="25" r="3.2" fill="#B6D4EC" opacity="0.85"/>' +
        '<circle cx="15" cy="15" r="2.2" fill="#B6D4EC" opacity="0.85"/>' +
        '</svg>'
    },
    {
      id: 'ladybug-house',
      emoji: '🏡',
      text: 'A tiny house for a ladybug',
      svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 80 64" class="starter-svg" aria-hidden="true" focusable="false">' +
        '<path d="M4 56q36-6 72 0v5H4Z" fill="#AAC6B0"/>' +
        '<path d="M19 55c0-11 2-20 4-24h14c2 4 4 13 4 24Z" fill="#FAF8F4" stroke="#DDD6C7" stroke-width="1.2"/>' +
        '<path d="M26 55v-9a4 4 0 0 1 8 0v9Z" fill="#C29A76"/>' +
        '<circle cx="30" cy="36" r="2.8" fill="#F4D679"/>' +
        '<path d="M10 33c0-14 9-22 20-22s20 8 20 22c0 3-40 3-40 0Z" fill="#EFA59A"/>' +
        '<circle cx="21" cy="23" r="3.2" fill="#FAF8F4"/><circle cx="34" cy="19" r="3.6" fill="#FAF8F4"/><circle cx="42" cy="27" r="2.5" fill="#FAF8F4"/>' +
        '<circle cx="52" cy="48" r="3.8" fill="#6E6249"/>' +
        '<path d="M50 45l-2.5-3m4 2.5L50 41" stroke="#6E6249" stroke-width="1.3" stroke-linecap="round"/>' +
        '<path d="M52 51a9 8.5 0 0 1 18 0Z" fill="#E98283"/>' +
        '<circle cx="58" cy="47.5" r="1.5" fill="#6E6249"/><circle cx="64" cy="47" r="1.5" fill="#6E6249"/><circle cx="61" cy="44" r="1.3" fill="#6E6249"/>' +
        '</svg>'
    },
    {
      id: 'pastel-butterfly',
      emoji: '🦋',
      text: 'A butterfly in your favorite colors',
      svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 80 64" class="starter-svg" aria-hidden="true" focusable="false">' +
        '<path d="M40 32C31 12 10 11 11 27c1 9 11 12 29 9Zm0 0c9-20 30-21 29-5-1 9-11 12-29 9Z" fill="#9D95CF"/>' +
        '<path d="M40 36c-16 2-24 14-15 20 8 5 15-3 15-15Zm0 0c16 2 24 14 15 20-8 5-15-3-15-15Z" fill="#EFA59A"/>' +
        '<circle cx="24" cy="25" r="5.5" fill="#F4D679"/><circle cx="56" cy="25" r="5.5" fill="#F4D679"/>' +
        '<circle cx="27" cy="46" r="4" fill="#C5DCAD"/><circle cx="53" cy="46" r="4" fill="#C5DCAD"/>' +
        '<circle cx="24" cy="25" r="2.2" fill="#F0C2D9"/><circle cx="56" cy="25" r="2.2" fill="#F0C2D9"/>' +
        '<rect x="37.5" y="21" width="5" height="27" rx="2.5" fill="#6E6249"/>' +
        '<path d="M39 22c-2-7-7-10-10-8m12 8c2-7 7-10 10-8" fill="none" stroke="#6E6249" stroke-width="1.8" stroke-linecap="round"/>' +
        '<circle cx="29" cy="14" r="2" fill="#F4D679"/><circle cx="51" cy="14" r="2" fill="#F4D679"/>' +
        '</svg>'
    },
    {
      id: 'friendly-monster',
      emoji: '👾',
      text: 'A friendly, funny monster',
      svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 80 64" class="starter-svg" aria-hidden="true" focusable="false">' +
        '<path d="M27 19c-5-7-2-12 3-11 2 4 3 7 4 10Zm26 0c5-7 2-12-3-11-2 4-3 7-4 10Z" fill="#F4D679"/>' +
        '<path d="M22 36c-9-2-13-8-10-13m46 13c9-2 13-8 10-13" fill="none" stroke="#88B6A0" stroke-width="5.5" stroke-linecap="round"/>' +
        '<rect x="27" y="49" width="8" height="9" rx="4" fill="#88B6A0"/><rect x="45" y="49" width="8" height="9" rx="4" fill="#88B6A0"/>' +
        '<ellipse cx="40" cy="35" rx="20" ry="19" fill="#88B6A0"/>' +
        '<ellipse cx="40" cy="43" rx="10" ry="7" fill="#D6CBEA"/>' +
        '<circle cx="33" cy="29" r="5.5" fill="#FFFFFF"/><circle cx="47" cy="28" r="4.5" fill="#FFFFFF"/>' +
        '<circle cx="34" cy="29" r="2.4" fill="#6E6249"/><circle cx="46.5" cy="28.5" r="2" fill="#6E6249"/>' +
        '<path d="M31 38c3 5.5 15 5.5 18 0" fill="none" stroke="#6E6249" stroke-width="2.2" stroke-linecap="round"/>' +
        '<path d="M35 39.5v3.5l3-2Z" fill="#FFFFFF"/>' +
        '<circle cx="26" cy="35" r="2.5" fill="#EFA59A" opacity="0.75"/><circle cx="54" cy="35" r="2.5" fill="#EFA59A" opacity="0.75"/>' +
        '</svg>'
    },
    {
      id: 'love-rainbow',
      emoji: '🌈',
      text: 'A rainbow for someone you love',
      svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 80 64" class="starter-svg" aria-hidden="true" focusable="false">' +
        '<rect x="5" y="6" width="70" height="52" rx="14" fill="#EEF4FA"/>' +
        '<path d="M16 43a24 24 0 0 1 48 0" fill="none" stroke="#EFA59A" stroke-width="5.5" stroke-linecap="round"/>' +
        '<path d="M21 43a19 19 0 0 1 38 0" fill="none" stroke="#F4D679" stroke-width="5.5" stroke-linecap="round"/>' +
        '<path d="M26 43a14 14 0 0 1 28 0" fill="none" stroke="#88B6A0" stroke-width="5.5" stroke-linecap="round"/>' +
        '<path d="M31 43a9 9 0 0 1 18 0" fill="none" stroke="#9D95CF" stroke-width="5.5" stroke-linecap="round"/>' +
        '<path d="M10 51c-2 0-4-2-4-4.5S8 42 11 42c1-3.5 4.5-6 8-6 4 0 7 2.5 7.5 6 2.5.3 4.5 2 4.5 4.5S29 51 26.5 51Z" fill="#FFFFFF"/>' +
        '<path d="M53.5 51c-2.5 0-4.5-2-4.5-4.5s2-4.2 4.5-4.5c.5-3.5 3.5-6 7.5-6 3.5 0 7 2.5 8 6 3 0 5 2 5 4.5S72 51 70 51Z" fill="#FFFFFF"/>' +
        '<path d="M40 53c-4-3-6.5-5.5-6.5-8.2a3.6 3.6 0 0 1 6.5-2 3.6 3.6 0 0 1 6.5 2c0 2.7-2.5 5.2-6.5 8.2Z" fill="#E98283"/>' +
        '</svg>'
    },
    {
      id: 'candy-tree',
      emoji: '🌳',
      text: 'A tree that grows candy',
      svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 80 64" class="starter-svg" aria-hidden="true" focusable="false">' +
        '<path d="M8 58q32-6 64 0v3H8Z" fill="#C5DCAD"/>' +
        '<path d="M35 58c1-8 1-16 0-22h10c-1 6-1 14 0 22Z" fill="#C29A76"/>' +
        '<circle cx="27" cy="30" r="13" fill="#88B6A0"/><circle cx="53" cy="30" r="13" fill="#88B6A0"/><circle cx="40" cy="21" r="15" fill="#AAC6B0"/>' +
        '<path d="M26 29v6m28-7v6" stroke="#FAF8F4" stroke-width="1.8" stroke-linecap="round"/>' +
        '<circle cx="26" cy="25.5" r="4.5" fill="#EFA59A"/><circle cx="54" cy="24.5" r="4.5" fill="#9D95CF"/>' +
        '<path d="M25 25.5a2 2 0 1 1 2-2m26 1a2 2 0 1 1 2-2" fill="none" stroke="#FFFFFF" stroke-width="1.3" stroke-linecap="round"/>' +
        '<path d="m34 15 3 2.5-3 2.5Zm14 0-3 2.5 3 2.5Z" fill="#EFB277"/>' +
        '<ellipse cx="41" cy="17.5" rx="4.5" ry="3.2" fill="#F4D679"/>' +
        '<path d="m34 33 3 2.5-3 2.5Zm14 0-3 2.5 3 2.5Z" fill="#DF9AC2"/>' +
        '<ellipse cx="41" cy="35.5" rx="4.2" ry="3" fill="#F0C2D9"/>' +
        '</svg>'
    },
    {
      id: 'sleepy-stars',
      emoji: '⭐',
      text: 'A sky full of sleepy stars',
      svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 80 64" class="starter-svg" aria-hidden="true" focusable="false">' +
        '<rect x="6" y="6" width="68" height="52" rx="14" fill="#9D95CF"/>' +
        '<path d="M25 14a11 11 0 1 0 6 19 10.5 10.5 0 0 1-6-19Z" fill="#F9EAC0"/>' +
        '<path d="M18 25q2.5 2 5 0" fill="none" stroke="#6E6249" stroke-width="1.4" stroke-linecap="round"/>' +
        '<path d="m51 22 3.8 7.7 8.6 1.3-6.2 6 1.4 8.5-7.6-4-7.6 4 1.4-8.5-6.2-6 8.6-1.3Z" fill="#F4D679" stroke="#F4D679" stroke-width="2.5" stroke-linejoin="round"/>' +
        '<path d="M46.5 34.5q2 1.8 4 0m2.5 0q2 1.8 4 0m-7 3.5q2 1.6 4 0" fill="none" stroke="#6E6249" stroke-width="1.3" stroke-linecap="round"/>' +
        '<path d="m61 11 1.6 3.5 3.8.5-2.8 2.6.7 3.8-3.3-1.8-3.3 1.8.7-3.8-2.8-2.6 3.8-.5Z" fill="#F9EAC0"/>' +
        '<path d="m29 41 1.5 3.2 3.5.5-2.6 2.4.6 3.5-3-1.6-3 1.6.6-3.5-2.6-2.4 3.5-.5Z" fill="#F3BAB5"/>' +
        '<circle cx="42" cy="17" r="1.6" fill="#FFFFFF" opacity="0.85"/><circle cx="15" cy="46" r="1.4" fill="#FFFFFF" opacity="0.75"/><circle cx="67" cy="47" r="1.5" fill="#FFFFFF" opacity="0.8"/>' +
        '</svg>'
    },
    {
      id: 'picnic-bear',
      emoji: '🐻',
      text: 'A teddy bear having a picnic',
      svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 80 64" class="starter-svg" aria-hidden="true" focusable="false">' +
        '<path d="M12 43h56l6 16H6Z" fill="#FAF8F4" stroke="#EFA59A" stroke-width="1.4" stroke-linejoin="round"/>' +
        '<path d="M12 43h14l-1.5 8H9Zm28 0h14l1.5 8H40ZM24.5 51H40v8H23Zm31 0H71l3 8H57Z" fill="#EFA59A" opacity="0.65"/>' +
        '<circle cx="21" cy="14" r="5" fill="#C29A76"/><circle cx="39" cy="14" r="5" fill="#C29A76"/>' +
        '<ellipse cx="30" cy="40" rx="12" ry="11" fill="#C29A76"/>' +
        '<ellipse cx="30" cy="42" rx="6.5" ry="6" fill="#F7D7AE"/>' +
        '<circle cx="30" cy="23" r="10.5" fill="#C29A76"/>' +
        '<ellipse cx="30" cy="26" rx="4.8" ry="3.6" fill="#F7D7AE"/>' +
        '<circle cx="26" cy="21" r="1.4" fill="#6E6249"/><circle cx="34" cy="21" r="1.4" fill="#6E6249"/>' +
        '<ellipse cx="30" cy="24.8" rx="1.8" ry="1.2" fill="#6E6249"/>' +
        '<path d="M28 27.5q2 1.8 4 0" fill="none" stroke="#6E6249" stroke-width="1.2" stroke-linecap="round"/>' +
        '<path d="M50 42h12l-2 9h-8Z" fill="#7BA9D2"/>' +
        '<path d="M48.5 42c0-5 3.5-8 7.5-8s7.5 3 7.5 8Z" fill="#F0C2D9"/>' +
        '<circle cx="56" cy="33" r="2.3" fill="#E98283"/>' +
        '</svg>'
    },
    {
      id: 'garden-life',
      emoji: '🌻',
      text: 'What lives in this garden?',
      svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 80 64" class="starter-svg" aria-hidden="true" focusable="false">' +
        '<circle cx="40" cy="26" r="22" fill="#E6F1F8"/>' +
        '<path d="M4 54q36-9 72 0v8H4Z" fill="#AAC6B0"/>' +
        '<path d="M22 54V30M40 54V22M58 54V32" fill="none" stroke="#88B6A0" stroke-width="3.4" stroke-linecap="round"/>' +
        '<path d="M40 44c-8-5-12 0-11 4 4 2 8 1 11-4Zm0-4c8-5 12 0 11 4-4 2-8 1-11-4Z" fill="#88B6A0"/>' +
        '<g fill="#F4D679"><circle cx="40" cy="8.5" r="5"/><circle cx="48.5" cy="14.5" r="5"/><circle cx="45.5" cy="24.5" r="5"/><circle cx="34.5" cy="24.5" r="5"/><circle cx="31.5" cy="14.5" r="5"/></g>' +
        '<circle cx="40" cy="17" r="6" fill="#C29A76"/>' +
        '<path d="M15 20l3.5 4L22 19l3.5 5 3.5-4v7a7 7 0 0 1-14 0Z" fill="#EFA59A"/>' +
        '<path d="M51 22l3.5 4L58 21l3.5 5 3.5-4v7a7 7 0 0 1-14 0Z" fill="#9D95CF"/>' +
        '<ellipse cx="68" cy="11" rx="3" ry="4.4" fill="#FFFFFF" transform="rotate(20 68 11)"/><ellipse cx="68" cy="15.5" rx="5.6" ry="4" fill="#F4D679"/>' +
        '<path d="M67 12v7m3.4-6.4v5.8" stroke="#6E6249" stroke-width="1.6"/>' +
        '</svg>'
    }
  ];
  /* === SVG_ILLUSTRATIONS_END === */

  const FALLBACK_CSS = `
:where(.paper-invitation.has-starter-cards) {
  pointer-events: none;
  max-width: 100%;
  box-sizing: border-box;
}
:where(.starter-cards) {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 10px;
  width: min(560px, 100%);
  max-width: 100%;
  margin: 14px auto 0;
  padding: 0 8px;
  box-sizing: border-box;
  pointer-events: none;
}
:where(.starter-card-wrap) {
  display: flex;
  flex-direction: column;
  align-items: stretch;
  gap: 6px;
  min-width: 0;
  pointer-events: none;
}
:where(.starter-card) {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: flex-start;
  gap: 6px;
  width: 100%;
  min-width: 44px;
  min-height: 44px;
  padding: 10px 8px;
  border: 1px solid #E5E3DA;
  border-radius: 16px;
  background: rgba(255, 254, 251, 0.94);
  color: #5E6655;
  font: 700 12px/1.25 var(--font-display, system-ui, sans-serif);
  text-align: center;
  cursor: pointer;
  pointer-events: auto;
  box-sizing: border-box;
  appearance: none;
}
:where(.starter-card__preview) {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 100%;
  height: 64px;
  overflow: hidden;
  pointer-events: none;
}
:where(.starter-card__preview svg) {
  display: block;
  width: 100%;
  height: 100%;
  max-width: 92px;
  max-height: 64px;
  object-fit: contain;
}
:where(.starter-card__label) {
  display: block;
  font-weight: 800;
  line-height: 1.2;
}
:where(.starter-card__prompt) {
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
  max-width: 100%;
  font-size: 11px;
  font-weight: 600;
  line-height: 1.25;
  color: #7A8270;
  word-break: break-word;
}
:where(.starter-speak-btn) {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  align-self: center;
  min-width: 44px;
  min-height: 44px;
  padding: 0 10px;
  border: 1px solid #E5E3DA;
  border-radius: 999px;
  background: rgba(255, 254, 251, 0.94);
  color: #5E6655;
  font-size: 16px;
  line-height: 1;
  cursor: pointer;
  pointer-events: auto;
  box-sizing: border-box;
  appearance: none;
}
:where(.starter-speak-btn[hidden]) {
  display: none;
}
@media (max-width: 420px) {
  :where(.starter-cards) {
    gap: 6px;
    padding: 0 4px;
  }
  :where(.starter-card) {
    padding: 8px 4px;
    font-size: 11px;
  }
  :where(.starter-card__preview) {
    height: 48px;
  }
}
@media (max-height: 500px) {
  :where(.paper-invitation.has-starter-cards .invitation-doodle) {
    max-height: 56px;
    margin-bottom: 4px;
  }
  :where(.paper-invitation.has-starter-cards p) {
    margin: 2px 0 0;
  }
  :where(.starter-cards) {
    margin-top: 8px;
    gap: 6px;
  }
  :where(.starter-card) {
    padding: 6px;
    gap: 3px;
  }
  :where(.starter-card__preview) {
    height: 36px;
  }
  :where(.starter-card__prompt) {
    -webkit-line-clamp: 1;
  }
}
`;

  let ideaObserver = null;
  let observedIdeaTextEl = null;
  let fallbackIdeaIndex = -1;
  let lastRenderedIdeaSvg = null;
  let lastRenderedTemplateKey = null;

  /**
   * Inject zero-specificity fallback styles once so studio.css and themes
   * override visual rules cleanly without !important.
   */
  function ensureFallbackStyles() {
    if (typeof document === 'undefined') return;
    if (document.getElementById(FALLBACK_STYLE_ID)) return;
    const style = document.createElement('style');
    style.id = FALLBACK_STYLE_ID;
    style.textContent = FALLBACK_CSS;
    const target = document.head || document.documentElement;
    if (target) {
      target.appendChild(style);
    }
  }

  /**
   * Resolve the matching scene entry for an idea prompt.
   */
  function findIdeaScene(ideaText) {
    const normalized = typeof ideaText === 'string' ? ideaText.trim() : '';
    if (!normalized || normalized === DEFAULT_IDEA_TEXT) {
      return null;
    }

    for (let i = 0; i < IDEA_SCENES.length; i++) {
      if (IDEA_SCENES[i].text === normalized) {
        return IDEA_SCENES[i];
      }
    }

    const lower = normalized.toLowerCase();
    for (let i = 0; i < IDEA_SCENES.length; i++) {
      if (IDEA_SCENES[i].text.toLowerCase().trim() === lower) {
        return IDEA_SCENES[i];
      }
    }

    for (let i = 0; i < IDEA_SCENES.length; i++) {
      const keyLower = IDEA_SCENES[i].text.toLowerCase().trim();
      if (keyLower && (lower.includes(keyLower) || keyLower.includes(lower))) {
        return IDEA_SCENES[i];
      }
    }

    return null;
  }

  /**
   * Resolve the best matching SVG illustration for an idea prompt.
   */
  function getIdeaSceneSvg(ideaText) {
    const match = findIdeaScene(ideaText);
    return match ? match.svg : DEFAULT_IDEA_SVG;
  }

  /**
   * Pick today's featured coloring template from window.Templates.
   */
  function getFeaturedTemplateInfo() {
    try {
      if (
        typeof window !== 'undefined' &&
        window.Templates &&
        typeof window.Templates.getAll === 'function'
      ) {
        const templates = window.Templates.getAll();
        if (Array.isArray(templates) && templates.length > 0) {
          const index = new Date().getDate() % templates.length;
          const template = templates[index] || templates[0];
          if (template) {
            return { template, index };
          }
        }
      }
    } catch (_) {
      // Ignore template registry errors and fall back cleanly
    }
    return { template: null, index: -1 };
  }

  /**
   * Check whether offline Web Speech synthesis is available.
   */
  function isSpeechSupported() {
    return (
      typeof window !== 'undefined' &&
      'speechSynthesis' in window &&
      Boolean(window.speechSynthesis) &&
      typeof window.SpeechSynthesisUtterance === 'function'
    );
  }

  /**
   * Speak text aloud offline via Web Speech API, honoring master mute.
   */
  function speak(text) {
    if (!isSpeechSupported()) return false;

    try {
      if (
        window.AudioManager &&
        typeof window.AudioManager.getMasterMuted === 'function' &&
        window.AudioManager.getMasterMuted() === true
      ) {
        return false;
      }
    } catch (_) {
      // Continue if AudioManager cannot be queried
    }

    const raw = typeof text === 'undefined' ? getCurrentIdea().text : text;
    const spoken = typeof raw === 'string' ? raw.trim() : '';
    if (!spoken) return false;

    try {
      const synth = window.speechSynthesis;
      if (typeof synth.cancel === 'function') {
        synth.cancel();
      }
      const utterance = new window.SpeechSynthesisUtterance(spoken);
      utterance.lang = 'en-US';
      utterance.rate = 0.92;
      utterance.pitch = 1.08;

      const speakBtn = typeof document !== 'undefined'
        ? document.querySelector('#paperInvitation .starter-speak-btn')
        : null;
      if (speakBtn) {
        const clearSpeaking = () => speakBtn.classList.remove('is-speaking');
        utterance.onstart = () => speakBtn.classList.add('is-speaking');
        utterance.onend = clearSpeaking;
        utterance.onerror = clearSpeaking;
      }

      synth.speak(utterance);
      return true;
    } catch (_) {
      return false;
    }
  }

  /**
   * Return the current drawing idea from #ideaText / #ideaEmoji or fallback state.
   */
  function getCurrentIdea() {
    const ideaTextEl = typeof document !== 'undefined' ? document.getElementById('ideaText') : null;
    const ideaEmojiEl = typeof document !== 'undefined' ? document.getElementById('ideaEmoji') : null;

    if (ideaTextEl) {
      const text = (ideaTextEl.textContent || '').trim() || DEFAULT_IDEA_TEXT;
      const match = findIdeaScene(text);
      const emoji =
        (ideaEmojiEl && ideaEmojiEl.textContent ? ideaEmojiEl.textContent.trim() : '') ||
        (match ? match.emoji : DEFAULT_IDEA_EMOJI);
      return {
        id: match ? match.id : 'default',
        emoji,
        text,
        svg: match ? match.svg : DEFAULT_IDEA_SVG,
        isDefault: text === DEFAULT_IDEA_TEXT
      };
    }

    if (fallbackIdeaIndex >= 0 && IDEA_SCENES[fallbackIdeaIndex]) {
      const entry = IDEA_SCENES[fallbackIdeaIndex];
      return {
        id: entry.id,
        emoji: entry.emoji,
        text: entry.text,
        svg: entry.svg,
        isDefault: false
      };
    }

    return {
      id: 'default',
      emoji: DEFAULT_IDEA_EMOJI,
      text: DEFAULT_IDEA_TEXT,
      svg: DEFAULT_IDEA_SVG,
      isDefault: true
    };
  }

  /**
   * Advance the fallback idea list without immediate repetition.
   */
  function cycleBuiltinIdea() {
    const count = IDEA_SCENES.length;
    if (count === 0) return;
    const offset = count > 1 ? 1 + Math.floor(Math.random() * (count - 1)) : 0;
    fallbackIdeaIndex = fallbackIdeaIndex < 0 ? Math.floor(Math.random() * count) : (fallbackIdeaIndex + offset) % count;

    const entry = IDEA_SCENES[fallbackIdeaIndex];
    const ideaTextEl = document.getElementById('ideaText');
    const ideaEmojiEl = document.getElementById('ideaEmoji');
    if (ideaEmojiEl) ideaEmojiEl.textContent = entry.emoji;
    if (ideaTextEl) ideaTextEl.textContent = entry.text;
  }

  /**
   * Action for Card 1: dismiss invitation, activate brush cleanly without
   * triggering #family-draw's second-tap variant popover, and focus #mainCanvas.
   */
  function selectFreeDraw() {
    if (typeof document === 'undefined') return;

    const invitation = document.getElementById('paperInvitation');
    if (invitation) {
      invitation.hidden = true;
    }

    const familyDraw = document.getElementById('family-draw');
    const paintbrush = document.getElementById('tool-paintbrush');

    if (familyDraw && !familyDraw.classList.contains('active')) {
      familyDraw.click();
    } else if (paintbrush) {
      paintbrush.click();
    } else if (familyDraw) {
      familyDraw.click();
    }

    const mainCanvas = document.getElementById('mainCanvas');
    if (mainCanvas && typeof mainCanvas.focus === 'function') {
      try {
        mainCanvas.focus({ preventScroll: true });
      } catch (_) {
        try {
          mainCanvas.focus();
        } catch (__) {
          // Ignore focus errors in restricted environments
        }
      }
    }
  }

  /**
   * Action for Card 2: launch today's featured coloring page directly via its
   * #templateGrid button, or fall back to opening the templates modal.
   */
  function selectFeaturedTemplate() {
    if (typeof document === 'undefined') return false;

    const info = getFeaturedTemplateInfo();
    const featured = info.template;
    const grid = document.getElementById('templateGrid');

    if (grid && featured) {
      const items = Array.from(grid.querySelectorAll('.template-item'));
      let match = null;

      if (featured.id) {
        match = items.find((el) => el.getAttribute('data-id') === featured.id) || null;
      }

      if (!match && featured.name) {
        match =
          items.find((el) => {
            if (el.getAttribute('aria-label') === featured.name) return true;
            if (el.getAttribute('title') === featured.name) return true;
            const labelEl = el.querySelector('.template-item__label');
            return Boolean(labelEl && labelEl.textContent && labelEl.textContent.trim() === featured.name);
          }) || null;
      }

      if (!match && info.index >= 0 && items[info.index]) {
        match = items[info.index];
      }

      if (match) {
        match.click();
        return true;
      }
    }

    const btnTemplates = document.getElementById('btn-templates');
    if (btnTemplates) {
      btnTemplates.click();
      return true;
    }

    return false;
  }

  /**
   * Sync Card 2 preview, label, and attributes with the featured template.
   */
  function refreshFeaturedTemplate(cardsRoot) {
    const root = cardsRoot || (typeof document !== 'undefined' ? document.querySelector('#paperInvitation .starter-cards') : null);
    if (!root) return null;

    const card = root.querySelector('.starter-card--template');
    if (!card) return null;

    const info = getFeaturedTemplateInfo();
    const featured = info.template;
    const previewEl = card.querySelector('.starter-card__preview');

    if (featured) {
      const name = featured.name || 'Coloring page';
      card.setAttribute('aria-label', `Start coloring page: ${name}`);
      if (featured.id) {
        card.setAttribute('data-template-id', featured.id);
      } else {
        card.removeAttribute('data-template-id');
      }
      const svgMarkup = featured.svg || FALLBACK_COLOR_SVG;
      const key = `${featured.id || name}:${svgMarkup.length}`;
      if (previewEl && lastRenderedTemplateKey !== key) {
        previewEl.innerHTML = svgMarkup;
        lastRenderedTemplateKey = key;
      }
    } else {
      card.setAttribute('aria-label', 'Start coloring page');
      card.removeAttribute('data-template-id');
      if (previewEl && lastRenderedTemplateKey !== '__fallback__') {
        previewEl.innerHTML = FALLBACK_COLOR_SVG;
        lastRenderedTemplateKey = '__fallback__';
      }
    }

    return featured;
  }

  /**
   * Sync Card 3 illustration, prompt text, aria-labels, and speak button visibility.
   */
  function refreshIdea() {
    const idea = getCurrentIdea();
    if (typeof document === 'undefined') return idea;

    const root = document.querySelector('#paperInvitation .starter-cards');
    if (!root) return idea;

    const ideaCard = root.querySelector('.starter-card--idea');
    if (ideaCard) {
      const previewEl = ideaCard.querySelector('.starter-card__preview');
      const promptEl = ideaCard.querySelector('.starter-card__prompt');
      const svgMarkup = getIdeaSceneSvg(idea.text);

      if (previewEl && lastRenderedIdeaSvg !== svgMarkup) {
        previewEl.innerHTML = svgMarkup;
        lastRenderedIdeaSvg = svgMarkup;
      }

      if (promptEl && promptEl.textContent !== idea.text) {
        promptEl.textContent = idea.text;
      }

      const cardAriaLabel = idea.isDefault
        ? 'Get a new drawing idea'
        : `Drawing idea: ${idea.text}. Tap for a new drawing idea`;
      ideaCard.setAttribute('aria-label', cardAriaLabel);
    }

    const speakBtn = root.querySelector('.starter-speak-btn');
    if (speakBtn) {
      speakBtn.hidden = !isSpeechSupported();
      const speakAriaLabel = idea.isDefault
        ? 'Hear drawing idea aloud'
        : `Hear drawing idea aloud: ${idea.text}`;
      speakBtn.setAttribute('aria-label', speakAriaLabel);
    }

    return idea;
  }

  /**
   * Observe #ideaText so external clicks (such as the footer #ideaButton)
   * keep Card 3 automatically synchronized.
   */
  function observeIdeaText() {
    if (typeof document === 'undefined' || typeof MutationObserver !== 'function') return;

    const ideaTextEl = document.getElementById('ideaText');
    if (!ideaTextEl) return;

    if (ideaObserver && observedIdeaTextEl === ideaTextEl) {
      return;
    }

    if (ideaObserver) {
      ideaObserver.disconnect();
      ideaObserver = null;
      observedIdeaTextEl = null;
    }

    ideaObserver = new MutationObserver(() => {
      refreshIdea();
    });
    ideaObserver.observe(ideaTextEl, {
      childList: true,
      characterData: true,
      subtree: true
    });
    observedIdeaTextEl = ideaTextEl;
  }

  /**
   * Create the three-card starter strip DOM and bind event listeners once.
   */
  function buildStarterCards() {
    const group = document.createElement('div');
    group.className = 'starter-cards';
    group.setAttribute('role', 'group');
    group.setAttribute('aria-label', 'Ways to start drawing');

    // Card 1: Free draw
    const drawBtn = document.createElement('button');
    drawBtn.type = 'button';
    drawBtn.className = 'starter-card starter-card--draw';
    drawBtn.setAttribute('data-starter', 'draw');
    drawBtn.setAttribute('aria-label', 'Free draw on blank paper');

    const drawPreview = document.createElement('span');
    drawPreview.className = 'starter-card__preview';
    drawPreview.setAttribute('aria-hidden', 'true');
    drawPreview.innerHTML = FREE_DRAW_SVG;

    const drawLabel = document.createElement('span');
    drawLabel.className = 'starter-card__label';
    drawLabel.textContent = 'Free draw';

    drawBtn.appendChild(drawPreview);
    drawBtn.appendChild(drawLabel);
    drawBtn.addEventListener('click', () => {
      selectFreeDraw();
    });

    // Card 2: Featured coloring template
    const templateBtn = document.createElement('button');
    templateBtn.type = 'button';
    templateBtn.className = 'starter-card starter-card--template';
    templateBtn.setAttribute('data-starter', 'template');
    templateBtn.setAttribute('aria-label', 'Start coloring page');

    const templatePreview = document.createElement('span');
    templatePreview.className = 'starter-card__preview';
    templatePreview.setAttribute('aria-hidden', 'true');
    templatePreview.innerHTML = FALLBACK_COLOR_SVG;

    const templateLabel = document.createElement('span');
    templateLabel.className = 'starter-card__label';
    templateLabel.textContent = 'Color';

    templateBtn.appendChild(templatePreview);
    templateBtn.appendChild(templateLabel);
    templateBtn.addEventListener('click', () => {
      selectFeaturedTemplate();
    });

    // Card 3 wrapper: Drawing idea + Tap-to-Hear button
    const ideaWrap = document.createElement('div');
    ideaWrap.className = 'starter-card-wrap starter-card-wrap--idea';

    const ideaBtn = document.createElement('button');
    ideaBtn.type = 'button';
    ideaBtn.className = 'starter-card starter-card--idea';
    ideaBtn.setAttribute('data-starter', 'idea');
    ideaBtn.setAttribute('aria-label', 'Get a new drawing idea');

    const ideaPreview = document.createElement('span');
    ideaPreview.className = 'starter-card__preview';
    ideaPreview.setAttribute('aria-hidden', 'true');
    ideaPreview.innerHTML = DEFAULT_IDEA_SVG;

    const ideaLabel = document.createElement('span');
    ideaLabel.className = 'starter-card__label';
    ideaLabel.textContent = 'Idea';

    const ideaPrompt = document.createElement('span');
    ideaPrompt.className = 'starter-card__prompt';
    ideaPrompt.textContent = DEFAULT_IDEA_TEXT;

    ideaBtn.appendChild(ideaPreview);
    ideaBtn.appendChild(ideaLabel);
    ideaBtn.appendChild(ideaPrompt);
    ideaBtn.addEventListener('click', () => {
      const footerIdeaBtn = document.getElementById('ideaButton');
      if (footerIdeaBtn) {
        footerIdeaBtn.click();
      } else {
        cycleBuiltinIdea();
      }
      refreshIdea();
    });

    const speakBtn = document.createElement('button');
    speakBtn.type = 'button';
    speakBtn.className = 'starter-speak-btn';
    speakBtn.setAttribute('aria-label', 'Hear drawing idea aloud');
    speakBtn.hidden = !isSpeechSupported();

    const speakIcon = document.createElement('span');
    speakIcon.setAttribute('aria-hidden', 'true');
    speakIcon.textContent = '🔊';
    speakBtn.appendChild(speakIcon);

    speakBtn.addEventListener('click', (event) => {
      event.stopPropagation();
      speak(getCurrentIdea().text);
    });

    ideaWrap.appendChild(ideaBtn);
    ideaWrap.appendChild(speakBtn);

    group.appendChild(drawBtn);
    group.appendChild(templateBtn);
    group.appendChild(ideaWrap);

    // Card 4: Garden stickers. js/app.js opens the sticker tray for it.
    const gardenBtn = document.createElement('button');
    gardenBtn.type = 'button';
    gardenBtn.className = 'starter-card starter-card--garden';
    gardenBtn.setAttribute('data-starter', 'garden');
    gardenBtn.setAttribute('aria-label', 'Make a garden with stickers');
    gardenBtn.innerHTML = '<span class="starter-card__preview" aria-hidden="true"></span><span class="starter-card__label">Garden</span>';
    gardenBtn.firstChild.innerHTML = IDEA_SCENES.find((scene) => scene.id === 'garden-life').svg;
    group.appendChild(gardenBtn);

    return group;
  }

  /**
   * Idempotently mount or refresh Starter Cards inside #paperInvitation.
   */
  function init() {
    if (typeof document === 'undefined') return false;

    ensureFallbackStyles();
    observeIdeaText();

    const invitation = document.getElementById('paperInvitation');
    if (!invitation) return false;

    invitation.removeAttribute('aria-hidden');
    invitation.classList.add('has-starter-cards');

    const doodle = invitation.querySelector('.invitation-doodle');
    if (doodle) {
      doodle.setAttribute('aria-hidden', 'true');
    }

    let cardsRoot = invitation.querySelector('.starter-cards');
    if (!cardsRoot) {
      lastRenderedIdeaSvg = null;
      lastRenderedTemplateKey = null;
      cardsRoot = buildStarterCards();
      invitation.appendChild(cardsRoot);
    }

    refreshFeaturedTemplate(cardsRoot);
    refreshIdea();

    return true;
  }

  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') {
      document.addEventListener(
        'DOMContentLoaded',
        () => {
          init();
        },
        { once: true }
      );
    } else {
      init();
    }
  }

  return {
    init,
    refreshIdea,
    speak,
    isSpeechSupported,
    getCurrentIdea,
    selectFreeDraw,
    selectFeaturedTemplate
  };
})();
