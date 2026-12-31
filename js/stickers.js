/**
 * Stickers — Data registry for all sticker categories and synchronous Original SVG/Canvas renderers
 * Used by the Stamp/Sticker tool
 */
window.Stickers = (function () {
  'use strict';

  const INK = '#4A433B';
  const SVG_OPEN = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" aria-hidden="true" focusable="false">';
  const SVG_CLOSE = '</svg>';

  const ORIGINAL_ITEMS = [
    {
      svgId: 'smiling-sun',
      name: 'Smiling Sun',
      emoji: '☀️',
      svg: SVG_OPEN +
        '<polygon points="32,3 28,14 36,14" fill="#FFA94D" stroke="#4A433B" stroke-width="1.8" stroke-linejoin="round" transform="rotate(0 32 32)"/>' +
        '<polygon points="32,6.5 28.8,14 35.2,14" fill="#FFD166" stroke="#4A433B" stroke-width="1.8" stroke-linejoin="round" transform="rotate(30 32 32)"/>' +
        '<polygon points="32,3 28,14 36,14" fill="#FFA94D" stroke="#4A433B" stroke-width="1.8" stroke-linejoin="round" transform="rotate(60 32 32)"/>' +
        '<polygon points="32,6.5 28.8,14 35.2,14" fill="#FFD166" stroke="#4A433B" stroke-width="1.8" stroke-linejoin="round" transform="rotate(90 32 32)"/>' +
        '<polygon points="32,3 28,14 36,14" fill="#FFA94D" stroke="#4A433B" stroke-width="1.8" stroke-linejoin="round" transform="rotate(120 32 32)"/>' +
        '<polygon points="32,6.5 28.8,14 35.2,14" fill="#FFD166" stroke="#4A433B" stroke-width="1.8" stroke-linejoin="round" transform="rotate(150 32 32)"/>' +
        '<polygon points="32,3 28,14 36,14" fill="#FFA94D" stroke="#4A433B" stroke-width="1.8" stroke-linejoin="round" transform="rotate(180 32 32)"/>' +
        '<polygon points="32,6.5 28.8,14 35.2,14" fill="#FFD166" stroke="#4A433B" stroke-width="1.8" stroke-linejoin="round" transform="rotate(210 32 32)"/>' +
        '<polygon points="32,3 28,14 36,14" fill="#FFA94D" stroke="#4A433B" stroke-width="1.8" stroke-linejoin="round" transform="rotate(240 32 32)"/>' +
        '<polygon points="32,6.5 28.8,14 35.2,14" fill="#FFD166" stroke="#4A433B" stroke-width="1.8" stroke-linejoin="round" transform="rotate(270 32 32)"/>' +
        '<polygon points="32,3 28,14 36,14" fill="#FFA94D" stroke="#4A433B" stroke-width="1.8" stroke-linejoin="round" transform="rotate(300 32 32)"/>' +
        '<polygon points="32,6.5 28.8,14 35.2,14" fill="#FFD166" stroke="#4A433B" stroke-width="1.8" stroke-linejoin="round" transform="rotate(330 32 32)"/>' +
        '<circle cx="32" cy="32" r="18.5" fill="#FFD55A" stroke="#4A433B" stroke-width="2.3"/>' +
        '<ellipse cx="25" cy="22" rx="5.5" ry="2.6" fill="#FFF4B8" transform="rotate(-30 25 22)"/>' +
        '<circle cx="25.5" cy="30" r="2.2" fill="#4A433B"/>' +
        '<circle cx="26.2" cy="29.2" r="0.8" fill="#FFFFFF"/>' +
        '<circle cx="38.5" cy="30" r="2.2" fill="#4A433B"/>' +
        '<circle cx="39.2" cy="29.2" r="0.8" fill="#FFFFFF"/>' +
        '<ellipse cx="21.5" cy="34.5" rx="3.3" ry="2.1" fill="#FF8FA3"/>' +
        '<ellipse cx="42.5" cy="34.5" rx="3.3" ry="2.1" fill="#FF8FA3"/>' +
        '<path d="M 26.5 35.5 Q 32 41.5 37.5 35.5" fill="none" stroke="#4A433B" stroke-width="2.2" stroke-linecap="round"/>' +
        SVG_CLOSE
    },
    {
      svgId: 'friendly-dino',
      name: 'Friendly Dino',
      emoji: '🦕',
      svg: SVG_OPEN +
        '<circle cx="35.5" cy="25" r="3.2" fill="#FF9B71" stroke="#4A433B" stroke-width="1.8"/>' +
        '<circle cx="32.5" cy="29.5" r="3.2" fill="#FF9B71" stroke="#4A433B" stroke-width="1.8"/>' +
        '<circle cx="25" cy="30.5" r="3.2" fill="#FF9B71" stroke="#4A433B" stroke-width="1.8"/>' +
        '<rect x="27" y="46" width="6.5" height="9.5" rx="3" fill="#5EC470" stroke="#4A433B" stroke-width="2"/>' +
        '<rect x="40" y="46" width="6.5" height="9.5" rx="3" fill="#5EC470" stroke="#4A433B" stroke-width="2"/>' +
        '<path d="M 21 44 Q 8 44 6 33 Q 11 38 22 36 Z" fill="#7ED687" stroke="#4A433B" stroke-width="2.2" stroke-linejoin="round"/>' +
        '<ellipse cx="30.5" cy="39.5" rx="16" ry="11.5" fill="#7ED687" stroke="#4A433B" stroke-width="2.2"/>' +
        '<path d="M 36 37 Q 37 24 40 18 L 49 20 Q 46 30 45 41 Z" fill="#7ED687" stroke="#4A433B" stroke-width="2.2" stroke-linejoin="round"/>' +
        '<circle cx="39" cy="36" r="6.5" fill="#7ED687"/>' +
        '<ellipse cx="33" cy="44.5" rx="9.5" ry="5.5" fill="#FFF4D2"/>' +
        '<rect x="20" y="46" width="7.5" height="10.5" rx="3.2" fill="#7ED687" stroke="#4A433B" stroke-width="2.1"/>' +
        '<rect x="34.5" y="46" width="7.5" height="10.5" rx="3.2" fill="#7ED687" stroke="#4A433B" stroke-width="2.1"/>' +
        '<ellipse cx="45" cy="18.5" rx="10.5" ry="8.2" fill="#7ED687" stroke="#4A433B" stroke-width="2.2"/>' +
        '<circle cx="22" cy="37" r="2.5" fill="#52B866"/>' +
        '<circle cx="27.5" cy="34" r="2" fill="#52B866"/>' +
        '<circle cx="25" cy="42" r="1.8" fill="#52B866"/>' +
        '<circle cx="47.5" cy="16.5" r="2.1" fill="#4A433B"/>' +
        '<circle cx="48.2" cy="15.8" r="0.8" fill="#FFFFFF"/>' +
        '<circle cx="52.5" cy="17.5" r="0.8" fill="#4A433B"/>' +
        '<ellipse cx="50" cy="20.5" rx="2.8" ry="1.8" fill="#FF8FA3"/>' +
        '<path d="M 47 22.5 Q 50.5 24.5 53.5 21.5" fill="none" stroke="#4A433B" stroke-width="1.9" stroke-linecap="round"/>' +
        '<path d="M 14 10.8 Q 14.9 14.1 18.2 15 Q 14.9 15.9 14 19.2 Q 13.1 15.9 9.8 15 Q 13.1 14.1 14 10.8 Z" fill="#FFD55A"/>' +
        SVG_CLOSE
    },
    {
      svgId: 'magic-rocket',
      name: 'Magic Rocket',
      emoji: '🚀',
      svg: SVG_OPEN +
        '<path d="M 24 47 Q 25 56 32 61 Q 39 56 40 47 Z" fill="#FF8A5B" stroke="#4A433B" stroke-width="2" stroke-linejoin="round"/>' +
        '<path d="M 27.5 47 Q 28.5 53.5 32 56.5 Q 35.5 53.5 36.5 47 Z" fill="#FFE066"/>' +
        '<path d="M 21 34 Q 10 39 11 50 L 22 45 Z" fill="#FF6B6B" stroke="#4A433B" stroke-width="2.2" stroke-linejoin="round"/>' +
        '<path d="M 43 34 Q 54 39 53 50 L 42 45 Z" fill="#FF6B6B" stroke="#4A433B" stroke-width="2.2" stroke-linejoin="round"/>' +
        '<rect x="24" y="44" width="16" height="5.5" rx="2.2" fill="#8E9AAF" stroke="#4A433B" stroke-width="2"/>' +
        '<path d="M 32 7 C 42 14 45 26 43 45 L 21 45 C 19 26 22 14 32 7 Z" fill="#FFFDF7" stroke="#4A433B" stroke-width="2.3" stroke-linejoin="round"/>' +
        '<path d="M 32 7 C 37.5 11 40.8 16 42 20 L 22 20 C 23.2 16 26.5 11 32 7 Z" fill="#FF6B6B" stroke="#4A433B" stroke-width="2.2" stroke-linejoin="round"/>' +
        '<rect x="21.2" y="40" width="21.6" height="5" fill="#FFD166" stroke="#4A433B" stroke-width="2"/>' +
        '<circle cx="32" cy="31" r="7.6" fill="#6EC6FF" stroke="#4A433B" stroke-width="2.2"/>' +
        '<circle cx="32" cy="31" r="5.2" fill="#B5E8FF"/>' +
        '<circle cx="30" cy="29" r="1.8" fill="#FFFFFF"/>' +
        '<path d="M 12 11.8 Q 12.9 15.1 16.2 16 Q 12.9 16.9 12 20.2 Q 11.1 16.9 7.8 16 Q 11.1 15.1 12 11.8 Z" fill="#FFD55A"/>' +
        '<path d="M 53 18.6 Q 53.7 21.3 56.4 22 Q 53.7 22.7 53 25.4 Q 52.3 22.7 49.6 22 Q 52.3 21.3 53 18.6 Z" fill="#B39DDB"/>' +
        '<circle cx="51" cy="13" r="1.8" fill="#FF9EB5"/>' +
        SVG_CLOSE
    },
    {
      svgId: 'rainbow-cloud',
      name: 'Rainbow Cloud',
      emoji: '🌈',
      svg: SVG_OPEN +
        '<path d="M 6 43 A 26 26 0 0 1 58 43 Z" fill="#FF7B7B" stroke="#4A433B" stroke-width="2.2" stroke-linejoin="round"/>' +
        '<path d="M 10 43 A 22 22 0 0 1 54 43 Z" fill="#FFB35C"/>' +
        '<path d="M 14 43 A 18 18 0 0 1 50 43 Z" fill="#FFE066"/>' +
        '<path d="M 18 43 A 14 14 0 0 1 46 43 Z" fill="#7ED687"/>' +
        '<path d="M 22.5 43 A 9.5 9.5 0 0 1 41.5 43 Z" fill="#6EC6FF"/>' +
        '<path d="M 17 58 L 47 58 C 55 58 56 46 48 45 C 49 39 42 36 38 39 C 36 33 28 33 26 39 C 22 36 15 39 16 45 C 8 46 9 58 17 58 Z" fill="#EEF7FF" stroke="#4A433B" stroke-width="2.3" stroke-linejoin="round"/>' +
        '<path d="M 16 55 Q 32 57.5 48 55" fill="none" stroke="#CFE7FA" stroke-width="2.4" stroke-linecap="round"/>' +
        '<circle cx="26" cy="47.5" r="2.1" fill="#4A433B"/>' +
        '<circle cx="26.7" cy="46.8" r="0.7" fill="#FFFFFF"/>' +
        '<circle cx="38" cy="47.5" r="2.1" fill="#4A433B"/>' +
        '<circle cx="38.7" cy="46.8" r="0.7" fill="#FFFFFF"/>' +
        '<ellipse cx="22" cy="51" rx="3.2" ry="2" fill="#FF9EB5"/>' +
        '<ellipse cx="42" cy="51" rx="3.2" ry="2" fill="#FF9EB5"/>' +
        '<path d="M 28.5 51 Q 32 55 35.5 51" fill="none" stroke="#4A433B" stroke-width="2" stroke-linecap="round"/>' +
        '<path d="M 10 11.2 Q 10.8 14.2 13.8 15 Q 10.8 15.8 10 18.8 Q 9.2 15.8 6.2 15 Q 9.2 14.2 10 11.2 Z" fill="#FFD55A"/>' +
        '<path d="M 54 11.6 Q 54.7 14.3 57.4 15 Q 54.7 15.7 54 18.4 Q 53.3 15.7 50.6 15 Q 53.3 14.3 54 11.6 Z" fill="#B39DDB"/>' +
        SVG_CLOSE
    },
    {
      svgId: 'cute-kitty',
      name: 'Cute Kitty',
      emoji: '🐱',
      svg: SVG_OPEN +
        '<polygon points="14,27 15,10 28,18" fill="#F6B06A" stroke="#4A433B" stroke-width="2.3" stroke-linejoin="round"/>' +
        '<polygon points="17.5,23 18,14.5 24.5,19" fill="#FFB3C1"/>' +
        '<polygon points="50,27 49,10 36,18" fill="#F6B06A" stroke="#4A433B" stroke-width="2.3" stroke-linejoin="round"/>' +
        '<polygon points="46.5,23 46,14.5 39.5,19" fill="#FFB3C1"/>' +
        '<ellipse cx="32" cy="36" rx="21" ry="18.5" fill="#F6B06A" stroke="#4A433B" stroke-width="2.3"/>' +
        '<line x1="27" y1="19.5" x2="27.8" y2="25" stroke="#DC8438" stroke-width="2.6" stroke-linecap="round"/>' +
        '<line x1="32" y1="18.5" x2="32" y2="25.5" stroke="#DC8438" stroke-width="2.6" stroke-linecap="round"/>' +
        '<line x1="37" y1="19.5" x2="36.2" y2="25" stroke="#DC8438" stroke-width="2.6" stroke-linecap="round"/>' +
        '<ellipse cx="32" cy="42.5" rx="10.5" ry="7.2" fill="#FFF6E5"/>' +
        '<circle cx="23.5" cy="34" r="2.5" fill="#4A433B"/>' +
        '<circle cx="24.3" cy="33" r="0.9" fill="#FFFFFF"/>' +
        '<circle cx="40.5" cy="34" r="2.5" fill="#4A433B"/>' +
        '<circle cx="41.3" cy="33" r="0.9" fill="#FFFFFF"/>' +
        '<ellipse cx="18.5" cy="39" rx="3.3" ry="2.1" fill="#FF8FA3"/>' +
        '<ellipse cx="45.5" cy="39" rx="3.3" ry="2.1" fill="#FF8FA3"/>' +
        '<polygon points="29.5,38.5 34.5,38.5 32,41.2" fill="#FF8FA3" stroke="#4A433B" stroke-width="1.5" stroke-linejoin="round"/>' +
        '<path d="M 27.5 43 Q 29.8 46 32 43 Q 34.2 46 36.5 43" fill="none" stroke="#4A433B" stroke-width="2" stroke-linecap="round"/>' +
        '<line x1="8" y1="36" x2="15.5" y2="37.5" stroke="#4A433B" stroke-width="1.8" stroke-linecap="round"/>' +
        '<line x1="8.5" y1="41.5" x2="15.5" y2="40.5" stroke="#4A433B" stroke-width="1.8" stroke-linecap="round"/>' +
        '<line x1="56" y1="36" x2="48.5" y2="37.5" stroke="#4A433B" stroke-width="1.8" stroke-linecap="round"/>' +
        '<line x1="55.5" y1="41.5" x2="48.5" y2="40.5" stroke="#4A433B" stroke-width="1.8" stroke-linecap="round"/>' +
        '<path d="M 54 8.5 Q 54.7 11.3 57.5 12 Q 54.7 12.7 54 15.5 Q 53.3 12.7 50.5 12 Q 53.3 11.3 54 8.5 Z" fill="#FF9EB5"/>' +
        SVG_CLOSE
    },
    {
      svgId: 'crowned-frog',
      name: 'Crowned Frog',
      emoji: '🐸',
      svg: SVG_OPEN +
        '<polygon points="23,18 21,8 27.5,12.5 32,6 36.5,12.5 43,8 41,18" fill="#FFD55A" stroke="#4A433B" stroke-width="2.1" stroke-linejoin="round"/>' +
        '<circle cx="32" cy="13.8" r="1.8" fill="#FF6B6B"/>' +
        '<circle cx="20" cy="25" r="8.5" fill="#7DD87D" stroke="#4A433B" stroke-width="2.3"/>' +
        '<circle cx="44" cy="25" r="8.5" fill="#7DD87D" stroke="#4A433B" stroke-width="2.3"/>' +
        '<ellipse cx="32" cy="39" rx="22" ry="16.5" fill="#7DD87D" stroke="#4A433B" stroke-width="2.3"/>' +
        '<ellipse cx="32" cy="31" rx="16" ry="7" fill="#7DD87D"/>' +
        '<ellipse cx="32" cy="47.5" rx="14" ry="6.5" fill="#E6F9D8"/>' +
        '<circle cx="20" cy="24.5" r="5.2" fill="#FFFFFF" stroke="#4A433B" stroke-width="1.9"/>' +
        '<circle cx="21" cy="24.5" r="2.6" fill="#4A433B"/>' +
        '<circle cx="21.8" cy="23.5" r="1" fill="#FFFFFF"/>' +
        '<circle cx="44" cy="24.5" r="5.2" fill="#FFFFFF" stroke="#4A433B" stroke-width="1.9"/>' +
        '<circle cx="43" cy="24.5" r="2.6" fill="#4A433B"/>' +
        '<circle cx="43.8" cy="23.5" r="1" fill="#FFFFFF"/>' +
        '<circle cx="29.5" cy="35" r="1.1" fill="#4A8F4A"/>' +
        '<circle cx="34.5" cy="35" r="1.1" fill="#4A8F4A"/>' +
        '<ellipse cx="16.5" cy="39.5" rx="3.8" ry="2.3" fill="#FF9EB5"/>' +
        '<ellipse cx="47.5" cy="39.5" rx="3.8" ry="2.3" fill="#FF9EB5"/>' +
        '<path d="M 21 40 Q 32 47.5 43 40" fill="none" stroke="#4A433B" stroke-width="2.3" stroke-linecap="round"/>' +
        '<path d="M 54 8.4 Q 54.8 11.2 57.6 12 Q 54.8 12.8 54 15.6 Q 53.2 12.8 50.4 12 Q 53.2 11.2 54 8.4 Z" fill="#FFD55A"/>' +
        SVG_CLOSE
    },
    {
      svgId: 'shooting-star',
      name: 'Shooting Star',
      emoji: '⭐',
      svg: SVG_OPEN +
        '<path d="M 7 43 Q 17 34 31 30" fill="none" stroke="#FF8C7A" stroke-width="5.5" stroke-linecap="round"/>' +
        '<path d="M 9 50 Q 20 40 34 35" fill="none" stroke="#FFE066" stroke-width="5.5" stroke-linecap="round"/>' +
        '<path d="M 14 55 Q 25 46 37 40" fill="none" stroke="#6EC6FF" stroke-width="5.5" stroke-linecap="round"/>' +
        '<circle cx="15" cy="45" r="1.4" fill="#FFFFFF"/>' +
        '<circle cx="22" cy="49" r="1.2" fill="#FFFFFF"/>' +
        '<polygon points="32.3,8.8 41.3,20.6 55.9,19.7 46.7,31.9 51.6,45.6 37.9,40.6 26.4,49.5 25.3,34.9 14.5,26.2 27.9,21.9" fill="#FFD55A" stroke="#4A433B" stroke-width="2.3" stroke-linejoin="round"/>' +
        '<ellipse cx="31" cy="22" rx="3.5" ry="1.7" fill="#FFF5C0" transform="rotate(-34 31 22)"/>' +
        '<circle cx="31" cy="29.5" r="2.1" fill="#4A433B"/>' +
        '<circle cx="31.7" cy="28.8" r="0.7" fill="#FFFFFF"/>' +
        '<circle cx="41" cy="29.5" r="2.1" fill="#4A433B"/>' +
        '<circle cx="41.7" cy="28.8" r="0.7" fill="#FFFFFF"/>' +
        '<ellipse cx="27.5" cy="33" rx="2.8" ry="1.8" fill="#FF8FA3"/>' +
        '<ellipse cx="44.5" cy="33" rx="2.8" ry="1.8" fill="#FF8FA3"/>' +
        '<path d="M 33 34 Q 36 37.5 39 34" fill="none" stroke="#4A433B" stroke-width="2" stroke-linecap="round"/>' +
        '<path d="M 13 13.8 Q 13.9 17.1 17.2 18 Q 13.9 18.9 13 22.2 Q 12.1 18.9 8.8 18 Q 12.1 17.1 13 13.8 Z" fill="#FFE066"/>' +
        '<path d="M 52 46.2 Q 52.8 49.2 55.8 50 Q 52.8 50.8 52 53.8 Q 51.2 50.8 48.2 50 Q 51.2 49.2 52 46.2 Z" fill="#B39DDB"/>' +
        SVG_CLOSE
    },
    {
      svgId: 'butterfly-friend',
      name: 'Butterfly Friend',
      emoji: '🦋',
      svg: SVG_OPEN +
        '<ellipse cx="18.5" cy="25" rx="13" ry="10.5" fill="#FF9EB5" stroke="#4A433B" stroke-width="2.2" transform="rotate(-20 18.5 25)"/>' +
        '<ellipse cx="45.5" cy="25" rx="13" ry="10.5" fill="#FF9EB5" stroke="#4A433B" stroke-width="2.2" transform="rotate(20 45.5 25)"/>' +
        '<circle cx="16.5" cy="23.5" r="4.6" fill="#FFE066" stroke="#4A433B" stroke-width="1.5"/>' +
        '<circle cx="47.5" cy="23.5" r="4.6" fill="#FFE066" stroke="#4A433B" stroke-width="1.5"/>' +
        '<circle cx="22.5" cy="28" r="1.8" fill="#FFFDF7"/>' +
        '<circle cx="41.5" cy="28" r="1.8" fill="#FFFDF7"/>' +
        '<ellipse cx="21" cy="43" rx="9.5" ry="8.2" fill="#B39DDB" stroke="#4A433B" stroke-width="2.2" transform="rotate(17 21 43)"/>' +
        '<ellipse cx="43" cy="43" rx="9.5" ry="8.2" fill="#B39DDB" stroke="#4A433B" stroke-width="2.2" transform="rotate(-17 43 43)"/>' +
        '<circle cx="20" cy="44" r="3.8" fill="#8FD3FF" stroke="#4A433B" stroke-width="1.5"/>' +
        '<circle cx="44" cy="44" r="3.8" fill="#8FD3FF" stroke="#4A433B" stroke-width="1.5"/>' +
        '<path d="M 29 14 Q 25 8 21 9" fill="none" stroke="#4A433B" stroke-width="2" stroke-linecap="round"/>' +
        '<circle cx="20.5" cy="9" r="2.2" fill="#FF8C7A" stroke="#4A433B" stroke-width="1.6"/>' +
        '<path d="M 35 14 Q 39 8 43 9" fill="none" stroke="#4A433B" stroke-width="2" stroke-linecap="round"/>' +
        '<circle cx="43.5" cy="9" r="2.2" fill="#FF8C7A" stroke="#4A433B" stroke-width="1.6"/>' +
        '<rect x="27.5" y="23" width="9" height="27" rx="4.5" fill="#FFE08A" stroke="#4A433B" stroke-width="2.2"/>' +
        '<line x1="28.8" y1="31" x2="35.2" y2="31" stroke="#E8A855" stroke-width="2.2" stroke-linecap="round"/>' +
        '<line x1="28.8" y1="37" x2="35.2" y2="37" stroke="#E8A855" stroke-width="2.2" stroke-linecap="round"/>' +
        '<line x1="28.8" y1="43" x2="35.2" y2="43" stroke="#E8A855" stroke-width="2.2" stroke-linecap="round"/>' +
        '<circle cx="32" cy="19.5" r="6.5" fill="#FFE08A" stroke="#4A433B" stroke-width="2.2"/>' +
        '<circle cx="29.8" cy="19" r="1.5" fill="#4A433B"/>' +
        '<circle cx="34.2" cy="19" r="1.5" fill="#4A433B"/>' +
        '<ellipse cx="27.6" cy="21" rx="1.8" ry="1.2" fill="#FF8FA3"/>' +
        '<ellipse cx="36.4" cy="21" rx="1.8" ry="1.2" fill="#FF8FA3"/>' +
        '<path d="M 30 22 Q 32 24 34 22" fill="none" stroke="#4A433B" stroke-width="1.6" stroke-linecap="round"/>' +
        SVG_CLOSE
    },
    {
      svgId: 'sparkle-unicorn',
      name: 'Sparkle Unicorn',
      emoji: '🦄',
      svg: SVG_OPEN +
        '<circle cx="18" cy="28" r="7.5" fill="#C4A5F5" stroke="#4A433B" stroke-width="2"/>' +
        '<circle cx="15" cy="38" r="7.2" fill="#8CE3B0" stroke="#4A433B" stroke-width="2"/>' +
        '<circle cx="16" cy="47" r="6.5" fill="#8FD3FF" stroke="#4A433B" stroke-width="2"/>' +
        '<polygon points="32,19 44,6 40,22" fill="#FFD55A" stroke="#4A433B" stroke-width="2.1" stroke-linejoin="round"/>' +
        '<line x1="35" y1="16" x2="40.5" y2="17.5" stroke="#E09F3E" stroke-width="1.8" stroke-linecap="round"/>' +
        '<line x1="38.5" y1="11.5" x2="42" y2="13" stroke="#E09F3E" stroke-width="1.8" stroke-linecap="round"/>' +
        '<polygon points="21,23 22,10 31,19" fill="#F2E6FF" stroke="#4A433B" stroke-width="2.1" stroke-linejoin="round"/>' +
        '<polygon points="23.2,20.5 23.6,13.8 28.5,18.8" fill="#FFB3C6"/>' +
        '<path d="M 19 36 Q 17 48 19 56 L 39 56 Q 38 45 36 37 Z" fill="#F2E6FF" stroke="#4A433B" stroke-width="2.2" stroke-linejoin="round"/>' +
        '<ellipse cx="32" cy="31" rx="13.5" ry="12.5" fill="#F2E6FF" stroke="#4A433B" stroke-width="2.2"/>' +
        '<ellipse cx="28" cy="38" rx="8.5" ry="6" fill="#F2E6FF"/>' +
        '<ellipse cx="44.5" cy="36.5" rx="9.5" ry="7.5" fill="#FFD6E0" stroke="#4A433B" stroke-width="2.2"/>' +
        '<path d="M 23 23 Q 29 16 37 22 Q 31 27 23 23 Z" fill="#FF9EB5" stroke="#4A433B" stroke-width="1.9" stroke-linejoin="round"/>' +
        '<circle cx="34.5" cy="29.5" r="2.3" fill="#4A433B"/>' +
        '<circle cx="35.2" cy="28.7" r="0.8" fill="#FFFFFF"/>' +
        '<line x1="32.2" y1="27.8" x2="30.5" y2="26.5" stroke="#4A433B" stroke-width="1.6" stroke-linecap="round"/>' +
        '<ellipse cx="37" cy="34.5" rx="3" ry="1.9" fill="#FF8FA3"/>' +
        '<circle cx="48" cy="34.5" r="1.1" fill="#C96C84"/>' +
        '<path d="M 44 39.5 Q 48 41.5 51 38.5" fill="none" stroke="#4A433B" stroke-width="1.8" stroke-linecap="round"/>' +
        '<path d="M 11 9.8 Q 11.9 13.1 15.2 14 Q 11.9 14.9 11 18.2 Q 10.1 14.9 6.8 14 Q 10.1 13.1 11 9.8 Z" fill="#FFD55A"/>' +
        '<path d="M 54 14.4 Q 54.8 17.2 57.6 18 Q 54.8 18.8 54 21.6 Q 53.2 18.8 50.4 18 Q 53.2 17.2 54 14.4 Z" fill="#B39DDB"/>' +
        SVG_CLOSE
    },
    {
      svgId: 'cozy-castle',
      name: 'Cozy Castle',
      emoji: '🏰',
      svg: SVG_OPEN +
        '<line x1="15.5" y1="13" x2="15.5" y2="7.5" stroke="#4A433B" stroke-width="1.6" stroke-linecap="round"/>' +
        '<polygon points="15.5,7.5 21.5,9.5 15.5,11.5" fill="#FFD55A" stroke="#4A433B" stroke-width="1.4" stroke-linejoin="round"/>' +
        '<line x1="48.5" y1="13" x2="48.5" y2="7.5" stroke="#4A433B" stroke-width="1.6" stroke-linecap="round"/>' +
        '<polygon points="48.5,7.5 54.5,9.5 48.5,11.5" fill="#FFD55A" stroke="#4A433B" stroke-width="1.4" stroke-linejoin="round"/>' +
        '<line x1="32" y1="9" x2="32" y2="3" stroke="#4A433B" stroke-width="1.8" stroke-linecap="round"/>' +
        '<polygon points="32,3 39.5,5.5 32,8" fill="#FF8C94" stroke="#4A433B" stroke-width="1.5" stroke-linejoin="round"/>' +
        '<rect x="9" y="25" width="13" height="30" fill="#FCE8D5" stroke="#4A433B" stroke-width="2.1"/>' +
        '<rect x="42" y="25" width="13" height="30" fill="#FCE8D5" stroke="#4A433B" stroke-width="2.1"/>' +
        '<polygon points="7,25.5 15.5,12.5 24,25.5" fill="#FF8C94" stroke="#4A433B" stroke-width="2.1" stroke-linejoin="round"/>' +
        '<polygon points="40,25.5 48.5,12.5 57,25.5" fill="#FF8C94" stroke="#4A433B" stroke-width="2.1" stroke-linejoin="round"/>' +
        '<rect x="20" y="22" width="24" height="33" fill="#FFF4E6" stroke="#4A433B" stroke-width="2.2"/>' +
        '<polygon points="18,22.5 32,8.5 46,22.5" fill="#9B8CE8" stroke="#4A433B" stroke-width="2.2" stroke-linejoin="round"/>' +
        '<path d="M 13 39 L 13 35 A 2.5 2.5 0 0 1 18 35 L 18 39 Z" fill="#8ED6FF" stroke="#4A433B" stroke-width="1.7"/>' +
        '<path d="M 46 39 L 46 35 A 2.5 2.5 0 0 1 51 35 L 51 39 Z" fill="#8ED6FF" stroke="#4A433B" stroke-width="1.7"/>' +
        '<path d="M 29 35 L 29 31 A 3 3 0 0 1 35 31 L 35 35 Z" fill="#8ED6FF" stroke="#4A433B" stroke-width="1.8"/>' +
        '<path d="M 25.5 55 L 25.5 45 A 6.5 6.5 0 0 1 38.5 45 L 38.5 55 Z" fill="#C98A5B" stroke="#4A433B" stroke-width="2.1"/>' +
        '<line x1="32" y1="38.5" x2="32" y2="55" stroke="#8F5B36" stroke-width="1.5"/>' +
        '<circle cx="29.5" cy="48" r="1.1" fill="#FFD55A"/>' +
        '<circle cx="34.5" cy="48" r="1.1" fill="#FFD55A"/>' +
        '<rect x="6" y="53.5" width="52" height="5" rx="2.5" fill="#7ED687" stroke="#4A433B" stroke-width="2"/>' +
        SVG_CLOSE
    },
    {
      svgId: 'happy-cupcake',
      name: 'Happy Cupcake',
      emoji: '🧁',
      svg: SVG_OPEN +
        '<polygon points="15,35 49,35 43.5,56 20.5,56" fill="#FFD166" stroke="#4A433B" stroke-width="2.3" stroke-linejoin="round"/>' +
        '<line x1="23" y1="36.5" x2="25.5" y2="54.5" stroke="#FF9B85" stroke-width="2.4" stroke-linecap="round"/>' +
        '<line x1="32" y1="36.5" x2="32" y2="54.5" stroke="#FF9B85" stroke-width="2.4" stroke-linecap="round"/>' +
        '<line x1="41" y1="36.5" x2="38.5" y2="54.5" stroke="#FF9B85" stroke-width="2.4" stroke-linecap="round"/>' +
        '<ellipse cx="32" cy="34" rx="20.5" ry="9" fill="#FF9EC7" stroke="#4A433B" stroke-width="2.2"/>' +
        '<ellipse cx="32" cy="26" rx="15.5" ry="7.8" fill="#FFB5D5" stroke="#4A433B" stroke-width="2.2"/>' +
        '<ellipse cx="32" cy="19" rx="9.5" ry="6.2" fill="#FFC9E0" stroke="#4A433B" stroke-width="2.2"/>' +
        '<line x1="20" y1="32" x2="23" y2="30.5" stroke="#6EC6FF" stroke-width="2.6" stroke-linecap="round"/>' +
        '<line x1="27" y1="25" x2="30" y2="26.5" stroke="#FFE066" stroke-width="2.6" stroke-linecap="round"/>' +
        '<line x1="38" y1="24" x2="41" y2="22.5" stroke="#7ED687" stroke-width="2.6" stroke-linecap="round"/>' +
        '<line x1="42" y1="32" x2="45" y2="33.5" stroke="#FFE066" stroke-width="2.6" stroke-linecap="round"/>' +
        '<line x1="33" y1="33" x2="36" y2="31.5" stroke="#FFFFFF" stroke-width="2.6" stroke-linecap="round"/>' +
        '<line x1="25" y1="19" x2="27.5" y2="18" stroke="#6EC6FF" stroke-width="2.4" stroke-linecap="round"/>' +
        '<path d="M 32 8 Q 34 3.5 38.5 4.5" fill="none" stroke="#5A8F52" stroke-width="2" stroke-linecap="round"/>' +
        '<circle cx="32" cy="12.2" r="5.2" fill="#FF5C6C" stroke="#4A433B" stroke-width="2.1"/>' +
        '<circle cx="30.2" cy="10.6" r="1.5" fill="#FFFFFF"/>' +
        '<circle cx="26.5" cy="45" r="2" fill="#4A433B"/>' +
        '<circle cx="27.2" cy="44.3" r="0.7" fill="#FFFFFF"/>' +
        '<circle cx="37.5" cy="45" r="2" fill="#4A433B"/>' +
        '<circle cx="38.2" cy="44.3" r="0.7" fill="#FFFFFF"/>' +
        '<ellipse cx="22.8" cy="48.2" rx="2.8" ry="1.7" fill="#FF8FA3"/>' +
        '<ellipse cx="41.2" cy="48.2" rx="2.8" ry="1.7" fill="#FF8FA3"/>' +
        '<path d="M 29 48.2 Q 32 51.5 35 48.2" fill="none" stroke="#4A433B" stroke-width="2" stroke-linecap="round"/>' +
        SVG_CLOSE
    },
    {
      svgId: 'art-palette',
      name: 'Art Palette',
      emoji: '🎨',
      svg: SVG_OPEN +
        '<path d="M 32 10 C 48 10 56 21 54 32 C 53 38 47 38 45 42 C 44 47 47 53 39 55 C 24 58 9 48 9 33 C 9 18 19 10 32 10 Z" fill="#E9B882" stroke="#4A433B" stroke-width="2.3" stroke-linejoin="round"/>' +
        '<path d="M 18 17 Q 23 13.5 28 13.5" fill="none" stroke="#F6D6AD" stroke-width="2.5" stroke-linecap="round"/>' +
        '<circle cx="35" cy="48" r="3.6" fill="#FFFDF7" stroke="#4A433B" stroke-width="2"/>' +
        '<circle cx="20.5" cy="22" r="4.7" fill="#FF6B6B" stroke="#4A433B" stroke-width="1.8"/>' +
        '<circle cx="19" cy="20.5" r="1.2" fill="#FFFFFF"/>' +
        '<circle cx="32.5" cy="17.5" r="4.7" fill="#FFD55A" stroke="#4A433B" stroke-width="1.8"/>' +
        '<circle cx="31" cy="16" r="1.2" fill="#FFFFFF"/>' +
        '<circle cx="44" cy="23" r="4.7" fill="#7ED687" stroke="#4A433B" stroke-width="1.8"/>' +
        '<circle cx="42.5" cy="21.5" r="1.2" fill="#FFFFFF"/>' +
        '<circle cx="16.5" cy="34.5" r="4.7" fill="#6EC6FF" stroke="#4A433B" stroke-width="1.8"/>' +
        '<circle cx="15" cy="33" r="1.2" fill="#FFFFFF"/>' +
        '<circle cx="24.5" cy="45" r="4.7" fill="#B39DDB" stroke="#4A433B" stroke-width="1.8"/>' +
        '<circle cx="23" cy="43.5" r="1.2" fill="#FFFFFF"/>' +
        '<g transform="translate(46 38) rotate(36)">' +
          '<rect x="-4" y="-3.2" width="21" height="6.4" rx="3.2" fill="#52B7A8" stroke="#4A433B" stroke-width="2"/>' +
          '<rect x="-10" y="-3.5" width="6.5" height="7" fill="#CBD5E1" stroke="#4A433B" stroke-width="1.9"/>' +
          '<path d="M -10 -3.5 Q -17 -3 -19 0 Q -17 3 -10 3.5 Z" fill="#FF6B6B" stroke="#4A433B" stroke-width="2" stroke-linejoin="round"/>' +
        '</g>' +
        '<path d="M 54 8.2 Q 54.8 11.2 57.8 12 Q 54.8 12.8 54 15.8 Q 53.2 12.8 50.2 12 Q 53.2 11.2 54 8.2 Z" fill="#FFD55A"/>' +
        SVG_CLOSE
    }
  ];

  // --- Garden kit ---
  // One list of parts makes both the tray's SVG and the drawing on the paper.
  // A part is a path { d } or an ellipse { e: [cx, cy, rx, ry, degrees] } with
  // fill, stroke and w (line width), in the same 64-unit square as the Originals.
  // Saved pictures name these pieces: never rename, remove or redraw a released
  // one into something else.
  const GARDEN_ITEMS = (function () {
    const E = (cx, cy, rx, ry, fill, w = 0, deg = 0) => ({ e: [cx, cy, rx, ry, deg], fill, ...(w ? { stroke: INK, w } : {}) });
    const P = (d, fill, w = 0) => ({ d, fill, ...(w ? { stroke: INK, w } : {}) });
    const L = (d, stroke, w) => ({ d, stroke, w });
    const limb = (d, color, w) => [L(d, INK, w + 4), L(d, color, w)];   // outlined stem, arm or leg
    const dots = (color, r, spots) => spots.map(([x, y]) => E(x, y, r, r, color));
    const eyes = (x1, x2, y, r = 1.9, ink = INK) => [x1, x2].flatMap((x) => [E(x, y, r, r, ink), E(x + r * .3, y - r * .35, r * .36, r * .36, '#FFFFFF')]);
    const cheeks = (x1, x2, y, color = '#FF8FA3') => [E(x1, y, 2.7, 1.7, color), E(x2, y, 2.7, 1.7, color)];
    const smile = (x, y, half = 3, drop = 3) => L(`M${x - half} ${y} Q${x} ${y + drop} ${x + half} ${y}`, INK, 1.8);
    const grin = (x, y) => P(`M${x - 4} ${y} Q${x} ${y + 1.4} ${x + 4} ${y} Q${x + 3} ${y + 4.2} ${x} ${y + 4.2} Q${x - 3} ${y + 4.2} ${x - 4} ${y} Z`, '#FFFFFF', 1.5);
    const ring = (count, turn, make) => Array.from({ length: count }, (_, i) => {
      const degrees = i * 360 / count + turn, a = degrees * Math.PI / 180;
      return make(Math.sin(a), -Math.cos(a), degrees);
    });
    const petals = (fill, turn) => ring(12, turn, (dx, dy, deg) => E(32 + dx * 13.6, 22.5 + dy * 13.6, 4.1, 7.4, fill, 1.8, deg));
    const blossom = (x, y, color, size = 1) => [
      ...ring(5, 0, (dx, dy) => E(x + dx * 2.3 * size, y + dy * 2.3 * size, 1.9 * size, 1.9 * size, color, .9)),
      E(x, y, 1.5 * size, 1.5 * size, '#FFF4B8')
    ];
    const tulip = (x, y, color, light) => [
      P(`M${x - 7.5} ${y - 7} Q${x - 9} ${y + 8} ${x} ${y + 8.5} Q${x + 9} ${y + 8} ${x + 7.5} ${y - 7} L${x + 3.6} ${y - 2} L${x} ${y - 9} L${x - 3.6} ${y - 2} Z`, color, 2.1),
      L(`M${x - 4.2} ${y + 1} Q${x - 4} ${y + 4} ${x - 1.6} ${y + 5.4}`, light, 1.8)
    ];
    const picket = (x) => [
      P(`M${x - 5} 58 V20 L${x} 12.5 L${x + 5} 20 V58 Q${x} 60 ${x - 5} 58 Z`, '#FFFDF7', 2.2),
      L(`M${x - 1.8} 22 V31`, '#E6DCC8', 1.6)
    ];
    const cloud = 'M12 58 Q2.5 56 3 46.5 Q1.5 36 11 32.5 Q11.5 20 23 19.5 Q32 10 41 19.5 Q52.5 20 53 32.5 Q62.5 36 61 46.5 Q61.5 56 52 58 Z';

    const item = (id, name, emoji, scale, parts) => ({ svgId: 'garden-' + id, name, emoji, scale, parts, svg: partsToSvg(parts) });
    return [
      item('sunflower', 'Sunflower', '🌻', 1.3, [
        ...limb('M32 36 Q30.5 50 32 60', '#5EC470', 3.4),
        P('M31.5 57 Q15 60 9.5 46 Q25 42 31.5 57 Z', '#7ED687', 2.2), L('M15.5 49.5 Q23 50.5 27.5 54.5', '#52B866', 1.6),
        P('M32.5 53 Q48 55 54 42 Q39 38.5 32.5 53 Z', '#7ED687', 2.2), L('M48 45.5 Q41 46.5 36.5 50.5', '#52B866', 1.6),
        ...petals('#FFA94D', 15), ...petals('#FFD55A', 0),
        E(32, 22.5, 9.6, 9.6, '#A8714A', 2.2), E(29.5, 19.3, 4.6, 2.8, '#C6905F', 0, -28),
        ...dots('#6E4830', 1, [[27.5, 24], [31, 27.5], [35.5, 26.5], [37, 22], [34.5, 18.2], [32, 22.8]])
      ]),
      item('tulips', 'Tulips', '🌷', 1, [
        ...limb('M15 32 Q18 48 29 60', '#5EC470', 2.6), ...limb('M49 32 Q46 48 35 60', '#5EC470', 2.6), ...limb('M32 22 V60', '#5EC470', 2.6),
        P('M31 61 Q14 58 9 43 Q25 44 31 61 Z', '#7ED687', 2.1), P('M33 61 Q50 58 55 43 Q39 44 33 61 Z', '#7ED687', 2.1),
        L('M15 48.5 Q21 51 25 55.5', '#52B866', 1.5), L('M49 48.5 Q43 51 39 55.5', '#52B866', 1.5),
        ...tulip(14.5, 25, '#B39DDB', '#D9CCF2'), ...tulip(49.5, 25, '#FFD55A', '#FFF4B8'), ...tulip(32, 14.5, '#FF7B8A', '#FFC2CB')
      ]),
      item('berry-bush', 'Berry bush', '🫐', 1.3, [
        P(cloud, '#5EC470', 2.3), E(23, 27, 7.5, 3.6, '#8FE09A', 0, -24),
        L('M14 44 Q18 48 23 46 M41 34 Q45 38 50 36 M30 53 Q34 56 39 53', '#43A65A', 1.8),
        ...[[17, 38], [30, 34.5], [44, 27.5], [37, 45], [51, 47], [22, 52]].flatMap(([x, y]) => [E(x, y, 4.1, 4.1, '#6C7BE0', 1.9), E(x - 1.2, y - 1.3, 1.2, 1.2, '#C9D0FF')])
      ]),
      item('apple-tree', 'Apple tree', '🌳', 2, [
        P('M26.5 38 Q28 52 21.5 60.5 Q32 63 42.5 60.5 Q36 52 37.5 38 Z', '#B07A4B', 2.2), L('M31 46 Q31.5 53 29.5 57', '#8A5A33', 1.6),
        P('M15 46 Q3 45 4 33.5 Q2 23 12 19.5 Q14 7 27 7.5 Q34 -1.5 43 6.5 Q55 7 55 19.5 Q63 24 60 34 Q60 45 48 46 Q40 50 32 46.5 Q23 50 15 46 Z', '#7ED687', 2.3),
        E(23, 14.5, 8, 3.6, '#B2EDB8', 0, -22), L('M12 34 Q16 38 21 36 M40 15 Q45 18 49 16 M29 41 Q34 43 38 40', '#52B866', 1.8),
        ...[[17, 27], [31, 23], [46, 26], [25, 38], [41, 36.5], [54, 35]].flatMap(([x, y]) => [L(`M${x} ${y - 3} Q${x + .5} ${y - 5.5} ${x + 2.4} ${y - 6}`, INK, 1.5), E(x, y, 3.9, 3.8, '#FF6B6B', 1.9), E(x - 1.3, y - 1.2, 1.1, .9, '#FFD0D0')])
      ]),
      item('bee', 'Bee', '🐝', .7, [
        P('M54 36 L62 39.5 L54 43 Z', INK, 1.6),
        E(33, 17, 8.5, 12.5, '#DDF3FF', 2.1, -16), E(46, 19.5, 7, 11, '#DDF3FF', 2.1, 18), E(31.5, 13.5, 2.4, 5, '#FFFFFF', 0, -16),
        E(36, 39, 21, 15.5, '#FFD55A', 2.3), L('M35.5 25.6 Q39.5 39 35.5 52.4', INK, 5), L('M46.5 28.5 Q49.5 39 46.5 49.5', INK, 4.6),
        L('M14.5 25 Q11.5 16 6.5 15.5 M22 23.5 Q21.5 14 16.5 11', INK, 2), ...dots(INK, 2.2, [[6.2, 15.3], [16.2, 10.6]]),
        E(17, 37.5, 13.8, 13.2, '#FFE48A', 2.3), ...eyes(11.8, 21.6, 35.6, 2.3), ...cheeks(8.6, 25, 41), smile(16.7, 41.5, 3.4, 5)
      ]),
      item('ladybug', 'Ladybug', '🐞', .7, [
        ...[24, 36, 49].map((x) => L(`M${x} 48 L${x - 1.5} 55.5`, INK, 3.2)),
        P('M13 49 Q13 16 38 15 Q61.5 16 61.5 49 Q38 53.5 13 49 Z', '#FF6B6B', 2.3), L('M39 15.4 Q36 32 38.5 51', INK, 2.1),
        E(24.5, 24, 5, 2.4, '#FFB0B0', 0, -40), ...dots(INK, 3.6, [[30, 30], [47, 26], [53, 39], [44, 42]]), E(29.5, 42.5, 2.8, 2.8, INK),
        L('M12 28 Q10 19 4.5 18.5 M19 26.5 Q20 18 15.5 14', INK, 2), ...dots(INK, 2.1, [[4.4, 18.3], [15.2, 13.6]]),
        E(15.5, 39, 12.6, 12, '#6B5F54', 2.3), E(10.6, 37, 3.6, 3.8, '#FFFFFF'), E(20.2, 37, 3.6, 3.8, '#FFFFFF'),
        ...eyes(11, 19.8, 37.4, 2, '#241A14'), ...cheeks(6.9, 24, 42.6), L('M12.4 43.5 Q15.5 47 18.6 43.5', '#FFFFFF', 1.8)
      ]),
      item('snail', 'Snail', '🐌', .8, [
        ...limb('M10 30 L6.5 15.5', '#F2C98F', 2.2), ...limb('M18 29 L20 14', '#F2C98F', 2.2),
        P('M4 37 Q4 27.5 13.5 27.5 Q23 27.5 23.5 37 Q24 47 34 47 L52 47.5 Q60 49 62 56 Q50 58.5 18 57.5 Q4 56 4 37 Z', '#F2C98F', 2.3), L('M22 53.5 H50', '#FBE3BF', 2),
        E(39.5, 31.5, 18, 17.5, '#FF9B71', 2.3), L('M39.5 48 Q52 46 52 33 Q51 21.5 39.5 21.5 Q29.5 22.5 29.5 32.5 Q30.5 40.5 38.5 40.5 Q45 39.5 44.5 33 Q43.5 28.5 39 29.5', '#C9603C', 2.6),
        E(29.5, 20.6, 4.6, 2.2, '#FFC7AE', 0, -40),
        ...[[6.2, 13], [20.4, 11.6]].flatMap(([x, y]) => [E(x, y, 4.4, 4.4, '#FFFFFF', 2), E(x + .3, y + .4, 2, 2, INK)]),
        ...cheeks(8.2, 19.4, 40.4), smile(13.6, 39.4, 3.2, 4.4)
      ]),
      item('caterpillar', 'Caterpillar', '🐛', .8, [
        ...[27, 37, 47, 56].map((x, i) => L(`M${x} ${[49, 44, 46, 51][i]} V${[57, 54.5, 55, 57.5][i]}`, INK, 3)),
        E(55, 45, 7.4, 8, '#7ED687', 2.2), E(46.5, 39, 8.6, 9.2, '#B8E986', 2.2), E(36.5, 37, 9.2, 9.8, '#7ED687', 2.2), E(27, 41.5, 8.8, 9.6, '#B8E986', 2.2),
        ...dots('#FFD55A', 2, [[56, 42], [47.5, 35.5], [37.5, 32.6]]),
        L('M11.5 24 Q9.5 13 4.5 11.5 M22 23 Q24 13 29.5 11.5', INK, 2.1), E(4.4, 10.8, 2.9, 2.9, '#FF8FA3', 1.8), E(29.8, 10.8, 2.9, 2.9, '#FF8FA3', 1.8),
        E(17, 36.5, 14.4, 14.6, '#7ED687', 2.3), E(10.5, 27, 4.6, 2.3, '#B2EDB8', 0, -36),
        ...eyes(11.4, 22.6, 34.6, 2.4), ...cheeks(7.6, 26.4, 40.6), smile(17, 41, 4, 5.6)
      ]),
      item('robin', 'Robin', '🐦', .8, [
        P('M46 40 L62 30.5 L59.5 44.5 L47 50 Z', '#8A6A50', 2.2),
        L('M27 53 V61 M21.5 61.5 L27 58.5 L31 61.5 M37 53 V61 M31.5 61.5 L37 58.5 L41.5 61.5', '#E08A3C', 2.4),
        P('M7.5 27 Q7 6 28 5 Q46 5.5 48.5 25 Q57 36 49.5 47.5 Q42 56.5 28 55.5 Q9 53.5 8.5 38 Z', '#A9835F', 2.3), E(33, 10.8, 6, 2.6, '#CDAA86', 0, 20),
        P('M8.6 33 Q15 26.5 25 29.5 Q36 34 34 45 Q31.5 53.5 26.5 54.2 Q10 52 9.4 38 Z', '#FF8A5B'), E(23, 48.5, 6.5, 4.2, '#FFE3CF'),
        P('M36 29.5 Q53 27.5 53.5 45 Q43 49.5 36.5 41.5 Q33.5 35 36 29.5 Z', '#8A6A50', 2.1), L('M42 36 Q46.5 37.5 48.5 41.5', '#6B4F3A', 1.6),
        P('M13.6 23.4 L18.8 21.4 L24 23.4 L18.8 29 Z', '#FFC247', 1.9), ...eyes(11.8, 26, 18.6, 2.4, '#241A14'), ...cheeks(9.9, 30.6, 24.4)
      ]),
      item('bunny', 'Bunny', '🐰', 1, [
        E(47.5, 50, 5.2, 5.2, '#FFF8EC', 2),
        E(23.5, 14, 5.6, 12, '#E8C9A4', 2.2, -9), E(23.8, 15, 2.6, 8.2, '#FFB3C1', 0, -9),
        E(40.5, 14, 5.6, 12, '#E8C9A4', 2.2, 9), E(40.2, 15, 2.6, 8.2, '#FFB3C1', 0, 9),
        E(32, 48.5, 14.5, 12.2, '#E8C9A4', 2.2), E(32, 51, 8.6, 8.2, '#FFF4E2'),
        E(22.5, 58.4, 6.4, 3.6, '#E8C9A4', 2.1), E(41.5, 58.4, 6.4, 3.6, '#E8C9A4', 2.1),
        E(32, 31.5, 16.2, 12.6, '#E8C9A4', 2.3), E(25, 24.2, 5, 2.2, '#F6E0C4', 0, -22), E(32, 36.6, 6.6, 4.6, '#FFF4E2'),
        ...eyes(24.5, 39.5, 30.5, 2.2), ...cheeks(20.6, 43.4, 35.4),
        P('M29.8 33.4 Q32 32.4 34.2 33.4 Q33.6 35.8 32 36 Q30.4 35.8 29.8 33.4 Z', '#E8718A'), L('M32 36 Q31.6 39 28.8 38.6 M32 36 Q32.4 39 35.2 38.6', INK, 1.7),
        E(27.4, 46.2, 3.4, 4, '#E8C9A4', 1.9, 18), E(36.6, 46.2, 3.4, 4, '#E8C9A4', 1.9, -18)
      ]),
      item('hill', 'Grassy hill', '🌿', 2.5, [
        P('M1.8 58.5 Q10 31 27 23 Q41 18 51 34 Q59 46 62.2 58.5 Q32 63.5 1.8 58.5 Z', '#7ED687', 2.2), P('M13 44 Q19 31 30 27.5 Q37 26 40 29 Q27 31 20 45 Q16 47 13 44 Z', '#B2EDB8'),
        L('M22 54 l-1.6 -4.4 M23.4 54 l.2 -5.4 M24.8 54 l2 -4 M46 48 l-1.6 -4.4 M47.4 48 l.2 -5.4 M48.8 48 l2 -4 M36 39 l-1.4 -3.8 M37.2 39 l.2 -4.6 M38.4 39 l1.8 -3.4', '#43A65A', 1.5),
        ...blossom(13, 53, '#FFFFFF', 1.1), ...blossom(35, 51, '#FF9EB5', 1.1), ...blossom(53.5, 54, '#FFD55A', 1.1), ...blossom(28, 41, '#B39DDB', 1)
      ]),
      item('pond', 'Pond', '💧', 1.8, [
        P('M4 43 Q1 30 16 27 Q24 18 39 22 Q58 21 61 35 Q65 50 48 54 Q34 60 21 54.5 Q6 54.5 4 43 Z', '#6EC6FF', 2.3), P('M10 42 Q8.5 34 19 32 Q26 26 38 28.5 Q51 28 53.5 35 Q40 32 28 36.5 Q16 38.5 10 42 Z', '#B5E8FF'),
        L('M34 47.5 Q38 45.5 42 47.5 M14 47 Q17 45.4 20 47', '#FFFFFF', 1.8),
        P('M25 41 L32.5 38.5 Q33.5 44 25 45.5 Q16.5 45 17 40.5 Q18 36.5 27 37 Z', '#5EC470', 1.9), P('M50 41 L56.5 39.5 Q57 44.5 49.5 45.5 Q42.5 44.8 43.5 41 Q45 37.6 52 38 Z', '#5EC470', 1.9),
        E(20.8, 36.5, 2.4, 4.4, '#FF9EB5', 1.6, -34), E(28, 36.5, 2.4, 4.4, '#FF9EB5', 1.6, 34), E(24.4, 35, 2.8, 5.2, '#FFC2CF', 1.7),
        E(7, 52, 5, 3.7, '#B8BECB', 2), E(15.5, 56.5, 5.8, 3.6, '#CDD2DC', 2), E(55.5, 53, 6, 4.2, '#B8BECB', 2),
        ...limb('M57 27 Q57 17 54.5 8', '#5EC470', 1.4), E(54.6, 10.5, 2.5, 5.8, '#A8714A', 1.9, -8), ...limb('M50 24 Q49.5 19 47.5 14.5', '#5EC470', 1.2), E(47.3, 15, 2.2, 4.6, '#A8714A', 1.8, -14)
      ]),
      item('fence', 'Fence', '🪵', 1.5, [
        P('M1.8 27 H62.2 V33.5 H1.8 Z', '#F3E9D6', 2.2), P('M1.8 43.5 H62.2 V50 H1.8 Z', '#F3E9D6', 2.2),
        ...[9.5, 24.5, 39.5, 54.5].flatMap(picket), ...dots('#B9AE9B', 1.1, [9.5, 24.5, 39.5, 54.5].flatMap((x) => [[x, 36], [x, 47]]))
      ]),
      item('watering-child', 'Child with a watering can', '🧒', 1.5, [
        ...limb('M19 47 V57', '#5C8FD6', 4.6), ...limb('M28.5 47 V57', '#5C8FD6', 4.6),
        P('M12.5 61.5 Q12 56 17.5 56 H22.4 V61.5 Z', '#FFD166', 2), P('M25.2 61.5 V56 H30 Q35.4 56 35 61.5 Z', '#FFD166', 2),
        ...limb('M15.5 34 Q9.5 39 10.5 45', '#FF9B71', 3.6), E(10.6, 46.4, 2.7, 2.7, '#F8D3B0', 1.8),
        P('M14 49.5 L14.8 34 Q15.5 28.5 23.8 28.5 Q32 28.5 32.8 34 L33.6 49.5 Q24 52 14 49.5 Z', '#FF9B71', 2.2), P('M17.4 50.4 V38.5 H30.2 V50.4 Q24 51.6 17.4 50.4 Z', '#5C8FD6', 1.9), L('M18.2 38 L17.6 30.6 M29.4 38 L30 30.6', '#5C8FD6', 2.4),
        P('M41.5 38.5 H55 L56.2 50.5 Q48.5 53 40.3 50.5 Z', '#63C7B2', 2.1), L('M43.5 38 Q48 28.5 53 38', INK, 2.2), ...limb('M55.4 47 L59.6 38.4', '#63C7B2', 1.7), E(60, 37, 1.7, 3.4, '#63C7B2', 1.6, 62), E(45, 42.5, 1.3, 2.6, '#A8E6D8'),
        ...dots('#6EC6FF', 1.2, [[61.4, 43], [60.4, 48.5], [62, 54]]),
        ...limb('M31.5 34 Q36 40.5 43 36.5', '#FF9B71', 3.6), E(44.6, 35.6, 2.7, 2.7, '#F8D3B0', 1.8),
        P('M10.6 21 Q9 3.4 23.8 2.6 Q38.6 3.4 37 21 L35.5 25 H12 Z', '#C8643A', 2.1), E(23.8, 18, 11.4, 11.2, '#F8D3B0', 2.2),
        P('M12.6 15.8 Q13.6 6.4 23.8 6.2 Q34 6.4 35 15.8 Q29.5 14.8 26.6 10.8 Q21 15.4 12.6 15.8 Z', '#C8643A', 1.6),
        ...eyes(19.5, 28.1, 18.8, 2.1), ...cheeks(16.3, 31.3, 22.8), grin(23.8, 22.6), ...dots('#DFA277', .6, [[22.4, 20.8], [25.2, 20.8]])
      ]),
      item('wheelchair-child', 'Child in a wheelchair with a flower basket', '🧒', 1.5, [
        ...limb('M8.5 28.5 L15 28.5 L17.5 46', '#8E9AAF', 1.6), ...limb('M40 47 L46.5 57 L55 57', '#8E9AAF', 1.6),
        P('M20 45 L20.5 32 Q21 25.5 28.5 25.5 Q36 25.5 36.5 32 L37 45 Z', '#6EC6FF', 2.2), ...limb('M27 43 L42.5 43 L46.5 51.5', '#7A6BB5', 5),
        P('M43 54.5 Q43 50.8 46.5 50.8 L49 50.8 Q54.5 51.5 54.5 55.5 L43 55.5 Z', '#FF6B6B', 2),
        { e: [24.5, 48.5, 12.4, 12.4, 0], stroke: INK, w: 5 }, { e: [24.5, 48.5, 12.4, 12.4, 0], stroke: '#FFD166', w: 1.9 },
        L('M24.5 38 V59 M14 48.5 H35 M17.1 41.1 L31.9 55.9 M31.9 41.1 L17.1 55.9', '#8E9AAF', 1.1), E(24.5, 48.5, 2.6, 2.6, '#FFD166', 1.8), E(41.5, 58, 3.2, 3.2, '#FFD166', 2),
        ...[[40, 27.5, '#FF8FA3'], [45.5, 25, '#FFD55A'], [51, 27.5, '#B39DDB']].flatMap(([x, y, color]) => [L(`M${x} ${y} L45.5 36`, '#52B866', 2), ...blossom(x, y, color)]),
        P('M37.5 32.5 H53.5 L51.5 40 Q51 41.5 49.5 41.5 H41.5 Q40 41.5 39.5 40 Z', '#D9A066', 2.1), L('M39.6 36.6 H51.6', '#B57B45', 1.4),
        ...limb('M26.5 31 Q29 39 38.5 37.5', '#6EC6FF', 3.4), E(39.6, 37.2, 2.7, 2.7, '#A06A45', 1.8),
        E(18.6, 7.8, 5.6, 5.6, '#33261F', 2), E(38.4, 7.8, 5.6, 5.6, '#33261F', 2), E(28.5, 15.5, 11.2, 10.8, '#A06A45', 2.2),
        P('M17.4 14.8 Q18 4.7 28.5 4.7 Q39 4.7 39.6 14.8 Q35.5 9.6 28.5 9.8 Q21.5 9.6 17.4 14.8 Z', '#33261F', 1.6), ...dots('#FFD55A', 1.5, [[18.2, 11.6], [38.8, 11.6]]),
        ...eyes(24.6, 33.4, 15.6, 2.2, '#241A14'), ...cheeks(21.3, 36.7, 19.4, '#C8604F'), grin(29, 19.6)
      ]),
      item('grandparent', 'Grandparent gardening', '🧓', 1.5, [
        ...limb('M24.5 49 V57', '#6B7A99', 4.8), ...limb('M34.5 49 V57', '#6B7A99', 4.8),
        P('M17.6 61.5 Q17.2 56.4 22.6 56.4 H28 V61.5 Z', '#5EC470', 2), P('M31 61.5 V56.4 H36.4 Q41.6 56.4 41.2 61.5 Z', '#5EC470', 2),
        ...limb('M20.5 36.5 Q13 40 12.6 45.5', '#B39DDB', 3.6), L('M12.6 47 V52', '#A8714A', 2.8), P('M9.6 51.5 H15.6 Q16 58 12.6 61 Q9.2 58 9.6 51.5 Z', '#B8BECB', 1.9), E(12.6, 46.6, 2.8, 2.8, '#DDA877', 1.8),
        P('M18.5 51.5 L19.4 37 Q20.4 31.5 29.5 31.5 Q38.6 31.5 39.6 37 L40.5 51.5 Q29.5 54 18.5 51.5 Z', '#B39DDB', 2.2), P('M23 52.4 V39 H36 V52.4 Q29.5 53.6 23 52.4 Z', '#FFF4D2', 1.8), L('M26.5 46 Q29.5 48.4 32.5 46', '#D9C48E', 1.5),
        L('M51 41 V29', '#52B866', 2.4), P('M51 36 Q44.5 36 43.6 31 Q50 30.4 51 36 Z', '#7ED687', 1.5), P('M51 34 Q57.5 34 58.6 29 Q52 28.4 51 34 Z', '#7ED687', 1.5), ...blossom(51, 24.4, '#FF8FA3', 1.7),
        P('M44 40.5 H58 L56 52 Q51 53.6 46 52 Z', '#E0805A', 2.1), P('M42.8 38.2 H59.2 V42.4 H42.8 Z', '#F09A74', 2),
        ...limb('M38.5 37 Q41 45.5 46 46.6', '#B39DDB', 3.6), E(47.4, 46.8, 2.8, 2.8, '#DDA877', 1.8),
        E(18.8, 21.5, 4, 5, '#F4F1EA', 1.9), E(40.2, 21.5, 4, 5, '#F4F1EA', 1.9), E(29.5, 20.6, 11, 11, '#DDA877', 2.2),
        E(29.5, 11.6, 18, 4.6, '#F4D58D', 2.1), P('M19.8 11 Q19.6 2.4 29.5 2.4 Q39.4 2.4 39.2 11 Q29.5 14.2 19.8 11 Z', '#F4D58D', 2.1), L('M20.4 9.4 Q29.5 12.4 38.6 9.4', '#E8718A', 2.4),
        ...eyes(25, 34, 20.8, 1.8, '#241A14'), { e: [25, 20.8, 3.7, 3.5, 0], stroke: INK, w: 1.3 }, { e: [34, 20.8, 3.7, 3.5, 0], stroke: INK, w: 1.3 }, L('M28.7 20.4 Q29.5 19.8 30.3 20.4', INK, 1.3),
        ...cheeks(22, 37, 25.6, '#E98A78'), smile(29.5, 25.8, 3.6, 4.4)
      ])
    ];
  })();

  function partsToSvg(parts) {
    return SVG_OPEN + '<g stroke-linecap="round" stroke-linejoin="round">' + parts.map((p) => {
      const look = `fill="${p.fill || 'none'}"` + (p.stroke ? ` stroke="${p.stroke}" stroke-width="${p.w}"` : '');
      if (p.d) return `<path d="${p.d}" ${look}/>`;
      const [x, y, rx, ry, deg] = p.e;
      return `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}"${deg ? ` transform="rotate(${deg} ${x} ${y})"` : ''} ${look}/>`;
    }).join('') + '</g>' + SVG_CLOSE;
  }

  function drawParts(ctx, parts) {
    for (const p of parts) {
      if (!p.path) {                       // built on first use, then kept
        p.path = new Path2D(p.d);
        if (p.e) p.path.ellipse(p.e[0], p.e[1], p.e[2], p.e[3], p.e[4] * Math.PI / 180, 0, Math.PI * 2);
      }
      if (p.fill) { ctx.fillStyle = p.fill; ctx.fill(p.path); }
      if (p.stroke) { ctx.strokeStyle = p.stroke; ctx.lineWidth = p.w; ctx.stroke(p.path); }
    }
  }

  const categories = {
    originals: {
      label: '✨ Originals',
      items: ORIGINAL_ITEMS
    },
    garden: {
      label: '🌻 Garden',
      items: GARDEN_ITEMS
    },
    animals: {
      label: '🐾 Animals',
      items: [
        { emoji: '🐱', name: 'Cat' },
        { emoji: '🐶', name: 'Dog' },
        { emoji: '🐰', name: 'Bunny' },
        { emoji: '🦋', name: 'Butterfly' },
        { emoji: '🦄', name: 'Unicorn' },
        { emoji: '🦕', name: 'Dinosaur' },
        { emoji: '🐸', name: 'Frog' },
        { emoji: '🐥', name: 'Chick' }
      ]
    },
    nature: {
      label: '🌿 Nature',
      items: [
        { emoji: '☀️', name: 'Sun' },
        { emoji: '🌙', name: 'Moon' },
        { emoji: '⭐', name: 'Star' },
        { emoji: '☁️', name: 'Cloud' },
        { emoji: '🌸', name: 'Flower' },
        { emoji: '🌲', name: 'Tree' },
        { emoji: '🌈', name: 'Rainbow' },
        { emoji: '🍃', name: 'Leaf' }
      ]
    },
    shapes: {
      label: '💎 Shapes',
      items: [
        { emoji: '❤️', name: 'Heart' },
        { emoji: '⭐', name: 'Star' },
        { emoji: '⚡', name: 'Lightning' },
        { emoji: '👑', name: 'Crown' },
        { emoji: '💎', name: 'Gem' },
        { emoji: '🔥', name: 'Fire' },
        { emoji: '💫', name: 'Sparkle' }
      ]
    },
    emojis: {
      label: '😊 Emojis',
      items: [
        { emoji: '😊', name: 'Smile' },
        { emoji: '😂', name: 'Laugh' },
        { emoji: '🤪', name: 'Silly' },
        { emoji: '😍', name: 'Love' },
        { emoji: '🤩', name: 'Star Eyes' },
        { emoji: '😎', name: 'Cool' },
        { emoji: '🥳', name: 'Party' }
      ]
    },
    fantasy: {
      label: '🧚 Fantasy',
      items: [
        { emoji: '🏰', name: 'Castle' },
        { emoji: '🐉', name: 'Dragon' },
        { emoji: '🧙', name: 'Wizard' },
        { emoji: '🧚', name: 'Fairy' },
        { emoji: '🗡️', name: 'Sword' },
        { emoji: '🔮', name: 'Crystal Ball' },
        { emoji: '🪄', name: 'Magic Wand' }
      ]
    },
    space: {
      label: '🚀 Space',
      items: [
        { emoji: '🚀', name: 'Rocket' },
        { emoji: '🪐', name: 'Planet' },
        { emoji: '👽', name: 'Alien' },
        { emoji: '👩‍🚀', name: 'Astronaut' },
        { emoji: '🌍', name: 'Earth' },
        { emoji: '🛸', name: 'UFO' },
        { emoji: '☄️', name: 'Comet' }
      ]
    },
    food: {
      label: '🍕 Food',
      items: [
        { emoji: '🍦', name: 'Ice Cream' },
        { emoji: '🍕', name: 'Pizza' },
        { emoji: '🧁', name: 'Cupcake' },
        { emoji: '🍎', name: 'Apple' },
        { emoji: '🍓', name: 'Strawberry' },
        { emoji: '🍩', name: 'Donut' },
        { emoji: '🍪', name: 'Cookie' }
      ]
    }
  };

  // --- Synchronous Canvas 2D Helpers ---

  function paint(ctx, fill, stroke, lineWidth) {
    if (fill) {
      ctx.fillStyle = fill;
      ctx.fill();
    }
    if (stroke) {
      ctx.strokeStyle = stroke;
      if (lineWidth) ctx.lineWidth = lineWidth;
      ctx.stroke();
    }
  }

  function roundRectPath(ctx, x, y, w, h, r) {
    const rad = Math.max(0, Math.min(r || 0, w / 2, h / 2));
    ctx.beginPath();
    ctx.moveTo(x + rad, y);
    ctx.lineTo(x + w - rad, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
    ctx.lineTo(x + w, y + h - rad);
    ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
    ctx.lineTo(x + rad, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
    ctx.lineTo(x, y + rad);
    ctx.quadraticCurveTo(x, y, x + rad, y);
    ctx.closePath();
  }

  function drawCircle(ctx, cx, cy, r, fill, stroke, lineWidth) {
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.closePath();
    paint(ctx, fill, stroke, lineWidth);
  }

  function drawEllipse(ctx, cx, cy, rx, ry, rotDeg, fill, stroke, lineWidth) {
    const rad = ((rotDeg || 0) * Math.PI) / 180;
    if (typeof ctx.ellipse === 'function') {
      ctx.beginPath();
      ctx.ellipse(cx, cy, rx, ry, rad, 0, Math.PI * 2);
      ctx.closePath();
      paint(ctx, fill, stroke, lineWidth);
    } else {
      ctx.save();
      try {
        ctx.translate(cx, cy);
        if (rad) ctx.rotate(rad);
        ctx.scale(rx, ry);
        ctx.beginPath();
        ctx.arc(0, 0, 1, 0, Math.PI * 2);
        ctx.closePath();
      } finally {
        ctx.restore();
      }
      paint(ctx, fill, stroke, lineWidth);
    }
  }

  function drawPolygon(ctx, pts, fill, stroke, lineWidth) {
    if (!pts || pts.length < 3) return;
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) {
      ctx.lineTo(pts[i][0], pts[i][1]);
    }
    ctx.closePath();
    paint(ctx, fill, stroke, lineWidth);
  }

  function drawLine(ctx, x1, y1, x2, y2, stroke, lineWidth) {
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    paint(ctx, null, stroke, lineWidth);
  }

  function drawQuad(ctx, x1, y1, cpx, cpy, x2, y2, stroke, lineWidth) {
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.quadraticCurveTo(cpx, cpy, x2, y2);
    paint(ctx, null, stroke, lineWidth);
  }

  function drawSparkle(ctx, cx, cy, r, fill) {
    const k = r * 0.22;
    ctx.beginPath();
    ctx.moveTo(cx, cy - r);
    ctx.quadraticCurveTo(cx + k, cy - k, cx + r, cy);
    ctx.quadraticCurveTo(cx + k, cy + k, cx, cy + r);
    ctx.quadraticCurveTo(cx - k, cy + k, cx - r, cy);
    ctx.quadraticCurveTo(cx - k, cy - k, cx, cy - r);
    ctx.closePath();
    paint(ctx, fill, null, 0);
  }

  function drawArchWindow(ctx, x, yBottom, w, h, fill, stroke, lineWidth) {
    const r = w / 2;
    const archY = yBottom - h + r;
    ctx.beginPath();
    ctx.moveTo(x, yBottom);
    ctx.lineTo(x, archY);
    ctx.arc(x + r, archY, r, Math.PI, 0, false);
    ctx.lineTo(x + w, yBottom);
    ctx.closePath();
    paint(ctx, fill, stroke, lineWidth);
  }

  const ORIGINAL_RENDERERS = {
    'smiling-sun': function (ctx) {
      for (let i = 0; i < 12; i++) {
        const isLong = i % 2 === 0;
        ctx.save();
        try {
          ctx.translate(32, 32);
          ctx.rotate((i * 30 * Math.PI) / 180);
          ctx.translate(-32, -32);
          if (isLong) {
            drawPolygon(ctx, [[32, 3], [28, 14], [36, 14]], '#FFA94D', INK, 1.8);
          } else {
            drawPolygon(ctx, [[32, 6.5], [28.8, 14], [35.2, 14]], '#FFD166', INK, 1.8);
          }
        } finally {
          ctx.restore();
        }
      }
      drawCircle(ctx, 32, 32, 18.5, '#FFD55A', INK, 2.3);
      drawEllipse(ctx, 25, 22, 5.5, 2.6, -30, '#FFF4B8', null, 0);
      drawCircle(ctx, 25.5, 30, 2.2, INK, null, 0);
      drawCircle(ctx, 26.2, 29.2, 0.8, '#FFFFFF', null, 0);
      drawCircle(ctx, 38.5, 30, 2.2, INK, null, 0);
      drawCircle(ctx, 39.2, 29.2, 0.8, '#FFFFFF', null, 0);
      drawEllipse(ctx, 21.5, 34.5, 3.3, 2.1, 0, '#FF8FA3', null, 0);
      drawEllipse(ctx, 42.5, 34.5, 3.3, 2.1, 0, '#FF8FA3', null, 0);
      drawQuad(ctx, 26.5, 35.5, 32, 41.5, 37.5, 35.5, INK, 2.2);
    },

    'friendly-dino': function (ctx) {
      drawCircle(ctx, 35.5, 25, 3.2, '#FF9B71', INK, 1.8);
      drawCircle(ctx, 32.5, 29.5, 3.2, '#FF9B71', INK, 1.8);
      drawCircle(ctx, 25, 30.5, 3.2, '#FF9B71', INK, 1.8);

      roundRectPath(ctx, 27, 46, 6.5, 9.5, 3);
      paint(ctx, '#5EC470', INK, 2);
      roundRectPath(ctx, 40, 46, 6.5, 9.5, 3);
      paint(ctx, '#5EC470', INK, 2);

      ctx.beginPath();
      ctx.moveTo(21, 44);
      ctx.quadraticCurveTo(8, 44, 6, 33);
      ctx.quadraticCurveTo(11, 38, 22, 36);
      ctx.closePath();
      paint(ctx, '#7ED687', INK, 2.2);

      drawEllipse(ctx, 30.5, 39.5, 16, 11.5, 0, '#7ED687', INK, 2.2);

      ctx.beginPath();
      ctx.moveTo(36, 37);
      ctx.quadraticCurveTo(37, 24, 40, 18);
      ctx.lineTo(49, 20);
      ctx.quadraticCurveTo(46, 30, 45, 41);
      ctx.closePath();
      paint(ctx, '#7ED687', INK, 2.2);

      drawCircle(ctx, 39, 36, 6.5, '#7ED687', null, 0);
      drawEllipse(ctx, 33, 44.5, 9.5, 5.5, 0, '#FFF4D2', null, 0);

      roundRectPath(ctx, 20, 46, 7.5, 10.5, 3.2);
      paint(ctx, '#7ED687', INK, 2.1);
      roundRectPath(ctx, 34.5, 46, 7.5, 10.5, 3.2);
      paint(ctx, '#7ED687', INK, 2.1);

      drawEllipse(ctx, 45, 18.5, 10.5, 8.2, 0, '#7ED687', INK, 2.2);

      drawCircle(ctx, 22, 37, 2.5, '#52B866', null, 0);
      drawCircle(ctx, 27.5, 34, 2, '#52B866', null, 0);
      drawCircle(ctx, 25, 42, 1.8, '#52B866', null, 0);

      drawCircle(ctx, 47.5, 16.5, 2.1, INK, null, 0);
      drawCircle(ctx, 48.2, 15.8, 0.8, '#FFFFFF', null, 0);
      drawCircle(ctx, 52.5, 17.5, 0.8, INK, null, 0);
      drawEllipse(ctx, 50, 20.5, 2.8, 1.8, 0, '#FF8FA3', null, 0);
      drawQuad(ctx, 47, 22.5, 50.5, 24.5, 53.5, 21.5, INK, 1.9);
      drawSparkle(ctx, 14, 15, 4.2, '#FFD55A');
    },

    'magic-rocket': function (ctx) {
      ctx.beginPath();
      ctx.moveTo(24, 47);
      ctx.quadraticCurveTo(25, 56, 32, 61);
      ctx.quadraticCurveTo(39, 56, 40, 47);
      ctx.closePath();
      paint(ctx, '#FF8A5B', INK, 2);

      ctx.beginPath();
      ctx.moveTo(27.5, 47);
      ctx.quadraticCurveTo(28.5, 53.5, 32, 56.5);
      ctx.quadraticCurveTo(35.5, 53.5, 36.5, 47);
      ctx.closePath();
      paint(ctx, '#FFE066', null, 0);

      ctx.beginPath();
      ctx.moveTo(21, 34);
      ctx.quadraticCurveTo(10, 39, 11, 50);
      ctx.lineTo(22, 45);
      ctx.closePath();
      paint(ctx, '#FF6B6B', INK, 2.2);

      ctx.beginPath();
      ctx.moveTo(43, 34);
      ctx.quadraticCurveTo(54, 39, 53, 50);
      ctx.lineTo(42, 45);
      ctx.closePath();
      paint(ctx, '#FF6B6B', INK, 2.2);

      roundRectPath(ctx, 24, 44, 16, 5.5, 2.2);
      paint(ctx, '#8E9AAF', INK, 2);

      ctx.beginPath();
      ctx.moveTo(32, 7);
      ctx.bezierCurveTo(42, 14, 45, 26, 43, 45);
      ctx.lineTo(21, 45);
      ctx.bezierCurveTo(19, 26, 22, 14, 32, 7);
      ctx.closePath();
      paint(ctx, '#FFFDF7', INK, 2.3);

      ctx.beginPath();
      ctx.moveTo(32, 7);
      ctx.bezierCurveTo(37.5, 11, 40.8, 16, 42, 20);
      ctx.lineTo(22, 20);
      ctx.bezierCurveTo(23.2, 16, 26.5, 11, 32, 7);
      ctx.closePath();
      paint(ctx, '#FF6B6B', INK, 2.2);

      ctx.beginPath();
      ctx.rect(21.2, 40, 21.6, 5);
      paint(ctx, '#FFD166', INK, 2);

      drawCircle(ctx, 32, 31, 7.6, '#6EC6FF', INK, 2.2);
      drawCircle(ctx, 32, 31, 5.2, '#B5E8FF', null, 0);
      drawCircle(ctx, 30, 29, 1.8, '#FFFFFF', null, 0);

      drawSparkle(ctx, 12, 16, 4.2, '#FFD55A');
      drawSparkle(ctx, 53, 22, 3.4, '#B39DDB');
      drawCircle(ctx, 51, 13, 1.8, '#FF9EB5', null, 0);
    },

    'rainbow-cloud': function (ctx) {
      const bands = [
        { r: 26, color: '#FF7B7B', stroke: INK },
        { r: 22, color: '#FFB35C', stroke: null },
        { r: 18, color: '#FFE066', stroke: null },
        { r: 14, color: '#7ED687', stroke: null },
        { r: 9.5, color: '#6EC6FF', stroke: null }
      ];
      for (let i = 0; i < bands.length; i++) {
        ctx.beginPath();
        ctx.arc(32, 43, bands[i].r, Math.PI, 0, false);
        ctx.closePath();
        paint(ctx, bands[i].color, bands[i].stroke, 2.2);
      }

      ctx.beginPath();
      ctx.moveTo(17, 58);
      ctx.lineTo(47, 58);
      ctx.bezierCurveTo(55, 58, 56, 46, 48, 45);
      ctx.bezierCurveTo(49, 39, 42, 36, 38, 39);
      ctx.bezierCurveTo(36, 33, 28, 33, 26, 39);
      ctx.bezierCurveTo(22, 36, 15, 39, 16, 45);
      ctx.bezierCurveTo(8, 46, 9, 58, 17, 58);
      ctx.closePath();
      paint(ctx, '#EEF7FF', INK, 2.3);

      drawQuad(ctx, 16, 55, 32, 57.5, 48, 55, '#CFE7FA', 2.4);
      drawCircle(ctx, 26, 47.5, 2.1, INK, null, 0);
      drawCircle(ctx, 26.7, 46.8, 0.7, '#FFFFFF', null, 0);
      drawCircle(ctx, 38, 47.5, 2.1, INK, null, 0);
      drawCircle(ctx, 38.7, 46.8, 0.7, '#FFFFFF', null, 0);
      drawEllipse(ctx, 22, 51, 3.2, 2, 0, '#FF9EB5', null, 0);
      drawEllipse(ctx, 42, 51, 3.2, 2, 0, '#FF9EB5', null, 0);
      drawQuad(ctx, 28.5, 51, 32, 55, 35.5, 51, INK, 2);
      drawSparkle(ctx, 10, 15, 3.8, '#FFD55A');
      drawSparkle(ctx, 54, 15, 3.4, '#B39DDB');
    },

    'cute-kitty': function (ctx) {
      drawPolygon(ctx, [[14, 27], [15, 10], [28, 18]], '#F6B06A', INK, 2.3);
      drawPolygon(ctx, [[17.5, 23], [18, 14.5], [24.5, 19]], '#FFB3C1', null, 0);
      drawPolygon(ctx, [[50, 27], [49, 10], [36, 18]], '#F6B06A', INK, 2.3);
      drawPolygon(ctx, [[46.5, 23], [46, 14.5], [39.5, 19]], '#FFB3C1', null, 0);

      drawEllipse(ctx, 32, 36, 21, 18.5, 0, '#F6B06A', INK, 2.3);
      drawLine(ctx, 27, 19.5, 27.8, 25, '#DC8438', 2.6);
      drawLine(ctx, 32, 18.5, 32, 25.5, '#DC8438', 2.6);
      drawLine(ctx, 37, 19.5, 36.2, 25, '#DC8438', 2.6);

      drawEllipse(ctx, 32, 42.5, 10.5, 7.2, 0, '#FFF6E5', null, 0);
      drawCircle(ctx, 23.5, 34, 2.5, INK, null, 0);
      drawCircle(ctx, 24.3, 33, 0.9, '#FFFFFF', null, 0);
      drawCircle(ctx, 40.5, 34, 2.5, INK, null, 0);
      drawCircle(ctx, 41.3, 33, 0.9, '#FFFFFF', null, 0);
      drawEllipse(ctx, 18.5, 39, 3.3, 2.1, 0, '#FF8FA3', null, 0);
      drawEllipse(ctx, 45.5, 39, 3.3, 2.1, 0, '#FF8FA3', null, 0);
      drawPolygon(ctx, [[29.5, 38.5], [34.5, 38.5], [32, 41.2]], '#FF8FA3', INK, 1.5);

      ctx.beginPath();
      ctx.moveTo(27.5, 43);
      ctx.quadraticCurveTo(29.8, 46, 32, 43);
      ctx.quadraticCurveTo(34.2, 46, 36.5, 43);
      paint(ctx, null, INK, 2);

      drawLine(ctx, 8, 36, 15.5, 37.5, INK, 1.8);
      drawLine(ctx, 8.5, 41.5, 15.5, 40.5, INK, 1.8);
      drawLine(ctx, 56, 36, 48.5, 37.5, INK, 1.8);
      drawLine(ctx, 55.5, 41.5, 48.5, 40.5, INK, 1.8);
      drawSparkle(ctx, 54, 12, 3.5, '#FF9EB5');
    },

    'crowned-frog': function (ctx) {
      drawPolygon(
        ctx,
        [[23, 18], [21, 8], [27.5, 12.5], [32, 6], [36.5, 12.5], [43, 8], [41, 18]],
        '#FFD55A',
        INK,
        2.1
      );
      drawCircle(ctx, 32, 13.8, 1.8, '#FF6B6B', null, 0);
      drawCircle(ctx, 20, 25, 8.5, '#7DD87D', INK, 2.3);
      drawCircle(ctx, 44, 25, 8.5, '#7DD87D', INK, 2.3);
      drawEllipse(ctx, 32, 39, 22, 16.5, 0, '#7DD87D', INK, 2.3);
      drawEllipse(ctx, 32, 31, 16, 7, 0, '#7DD87D', null, 0);
      drawEllipse(ctx, 32, 47.5, 14, 6.5, 0, '#E6F9D8', null, 0);

      drawCircle(ctx, 20, 24.5, 5.2, '#FFFFFF', INK, 1.9);
      drawCircle(ctx, 21, 24.5, 2.6, INK, null, 0);
      drawCircle(ctx, 21.8, 23.5, 1, '#FFFFFF', null, 0);
      drawCircle(ctx, 44, 24.5, 5.2, '#FFFFFF', INK, 1.9);
      drawCircle(ctx, 43, 24.5, 2.6, INK, null, 0);
      drawCircle(ctx, 43.8, 23.5, 1, '#FFFFFF', null, 0);

      drawCircle(ctx, 29.5, 35, 1.1, '#4A8F4A', null, 0);
      drawCircle(ctx, 34.5, 35, 1.1, '#4A8F4A', null, 0);
      drawEllipse(ctx, 16.5, 39.5, 3.8, 2.3, 0, '#FF9EB5', null, 0);
      drawEllipse(ctx, 47.5, 39.5, 3.8, 2.3, 0, '#FF9EB5', null, 0);
      drawQuad(ctx, 21, 40, 32, 47.5, 43, 40, INK, 2.3);
      drawSparkle(ctx, 54, 12, 3.6, '#FFD55A');
    },

    'shooting-star': function (ctx) {
      drawQuad(ctx, 7, 43, 17, 34, 31, 30, '#FF8C7A', 5.5);
      drawQuad(ctx, 9, 50, 20, 40, 34, 35, '#FFE066', 5.5);
      drawQuad(ctx, 14, 55, 25, 46, 37, 40, '#6EC6FF', 5.5);
      drawCircle(ctx, 15, 45, 1.4, '#FFFFFF', null, 0);
      drawCircle(ctx, 22, 49, 1.2, '#FFFFFF', null, 0);

      drawPolygon(
        ctx,
        [
          [32.3, 8.8], [41.3, 20.6], [55.9, 19.7], [46.7, 31.9], [51.6, 45.6],
          [37.9, 40.6], [26.4, 49.5], [25.3, 34.9], [14.5, 26.2], [27.9, 21.9]
        ],
        '#FFD55A',
        INK,
        2.3
      );
      drawEllipse(ctx, 31, 22, 3.5, 1.7, -34, '#FFF5C0', null, 0);
      drawCircle(ctx, 31, 29.5, 2.1, INK, null, 0);
      drawCircle(ctx, 31.7, 28.8, 0.7, '#FFFFFF', null, 0);
      drawCircle(ctx, 41, 29.5, 2.1, INK, null, 0);
      drawCircle(ctx, 41.7, 28.8, 0.7, '#FFFFFF', null, 0);
      drawEllipse(ctx, 27.5, 33, 2.8, 1.8, 0, '#FF8FA3', null, 0);
      drawEllipse(ctx, 44.5, 33, 2.8, 1.8, 0, '#FF8FA3', null, 0);
      drawQuad(ctx, 33, 34, 36, 37.5, 39, 34, INK, 2);
      drawSparkle(ctx, 13, 18, 4.2, '#FFE066');
      drawSparkle(ctx, 52, 50, 3.8, '#B39DDB');
    },

    'butterfly-friend': function (ctx) {
      drawEllipse(ctx, 18.5, 25, 13, 10.5, -20, '#FF9EB5', INK, 2.2);
      drawEllipse(ctx, 45.5, 25, 13, 10.5, 20, '#FF9EB5', INK, 2.2);
      drawCircle(ctx, 16.5, 23.5, 4.6, '#FFE066', INK, 1.5);
      drawCircle(ctx, 47.5, 23.5, 4.6, '#FFE066', INK, 1.5);
      drawCircle(ctx, 22.5, 28, 1.8, '#FFFDF7', null, 0);
      drawCircle(ctx, 41.5, 28, 1.8, '#FFFDF7', null, 0);

      drawEllipse(ctx, 21, 43, 9.5, 8.2, 17, '#B39DDB', INK, 2.2);
      drawEllipse(ctx, 43, 43, 9.5, 8.2, -17, '#B39DDB', INK, 2.2);
      drawCircle(ctx, 20, 44, 3.8, '#8FD3FF', INK, 1.5);
      drawCircle(ctx, 44, 44, 3.8, '#8FD3FF', INK, 1.5);

      drawQuad(ctx, 29, 14, 25, 8, 21, 9, INK, 2);
      drawCircle(ctx, 20.5, 9, 2.2, '#FF8C7A', INK, 1.6);
      drawQuad(ctx, 35, 14, 39, 8, 43, 9, INK, 2);
      drawCircle(ctx, 43.5, 9, 2.2, '#FF8C7A', INK, 1.6);

      roundRectPath(ctx, 27.5, 23, 9, 27, 4.5);
      paint(ctx, '#FFE08A', INK, 2.2);
      drawLine(ctx, 28.8, 31, 35.2, 31, '#E8A855', 2.2);
      drawLine(ctx, 28.8, 37, 35.2, 37, '#E8A855', 2.2);
      drawLine(ctx, 28.8, 43, 35.2, 43, '#E8A855', 2.2);

      drawCircle(ctx, 32, 19.5, 6.5, '#FFE08A', INK, 2.2);
      drawCircle(ctx, 29.8, 19, 1.5, INK, null, 0);
      drawCircle(ctx, 34.2, 19, 1.5, INK, null, 0);
      drawEllipse(ctx, 27.6, 21, 1.8, 1.2, 0, '#FF8FA3', null, 0);
      drawEllipse(ctx, 36.4, 21, 1.8, 1.2, 0, '#FF8FA3', null, 0);
      drawQuad(ctx, 30, 22, 32, 24, 34, 22, INK, 1.6);
    },

    'sparkle-unicorn': function (ctx) {
      drawCircle(ctx, 18, 28, 7.5, '#C4A5F5', INK, 2);
      drawCircle(ctx, 15, 38, 7.2, '#8CE3B0', INK, 2);
      drawCircle(ctx, 16, 47, 6.5, '#8FD3FF', INK, 2);

      drawPolygon(ctx, [[32, 19], [44, 6], [40, 22]], '#FFD55A', INK, 2.1);
      drawLine(ctx, 35, 16, 40.5, 17.5, '#E09F3E', 1.8);
      drawLine(ctx, 38.5, 11.5, 42, 13, '#E09F3E', 1.8);

      drawPolygon(ctx, [[21, 23], [22, 10], [31, 19]], '#F2E6FF', INK, 2.1);
      drawPolygon(ctx, [[23.2, 20.5], [23.6, 13.8], [28.5, 18.8]], '#FFB3C6', null, 0);

      ctx.beginPath();
      ctx.moveTo(19, 36);
      ctx.quadraticCurveTo(17, 48, 19, 56);
      ctx.lineTo(39, 56);
      ctx.quadraticCurveTo(38, 45, 36, 37);
      ctx.closePath();
      paint(ctx, '#F2E6FF', INK, 2.2);

      drawEllipse(ctx, 32, 31, 13.5, 12.5, 0, '#F2E6FF', INK, 2.2);
      drawEllipse(ctx, 28, 38, 8.5, 6, 0, '#F2E6FF', null, 0);
      drawEllipse(ctx, 44.5, 36.5, 9.5, 7.5, 0, '#FFD6E0', INK, 2.2);

      ctx.beginPath();
      ctx.moveTo(23, 23);
      ctx.quadraticCurveTo(29, 16, 37, 22);
      ctx.quadraticCurveTo(31, 27, 23, 23);
      ctx.closePath();
      paint(ctx, '#FF9EB5', INK, 1.9);

      drawCircle(ctx, 34.5, 29.5, 2.3, INK, null, 0);
      drawCircle(ctx, 35.2, 28.7, 0.8, '#FFFFFF', null, 0);
      drawLine(ctx, 32.2, 27.8, 30.5, 26.5, INK, 1.6);
      drawEllipse(ctx, 37, 34.5, 3, 1.9, 0, '#FF8FA3', null, 0);
      drawCircle(ctx, 48, 34.5, 1.1, '#C96C84', null, 0);
      drawQuad(ctx, 44, 39.5, 48, 41.5, 51, 38.5, INK, 1.8);
      drawSparkle(ctx, 11, 14, 4.2, '#FFD55A');
      drawSparkle(ctx, 54, 18, 3.6, '#B39DDB');
    },

    'cozy-castle': function (ctx) {
      drawLine(ctx, 15.5, 13, 15.5, 7.5, INK, 1.6);
      drawPolygon(ctx, [[15.5, 7.5], [21.5, 9.5], [15.5, 11.5]], '#FFD55A', INK, 1.4);
      drawLine(ctx, 48.5, 13, 48.5, 7.5, INK, 1.6);
      drawPolygon(ctx, [[48.5, 7.5], [54.5, 9.5], [48.5, 11.5]], '#FFD55A', INK, 1.4);
      drawLine(ctx, 32, 9, 32, 3, INK, 1.8);
      drawPolygon(ctx, [[32, 3], [39.5, 5.5], [32, 8]], '#FF8C94', INK, 1.5);

      ctx.beginPath();
      ctx.rect(9, 25, 13, 30);
      paint(ctx, '#FCE8D5', INK, 2.1);

      ctx.beginPath();
      ctx.rect(42, 25, 13, 30);
      paint(ctx, '#FCE8D5', INK, 2.1);

      drawPolygon(ctx, [[7, 25.5], [15.5, 12.5], [24, 25.5]], '#FF8C94', INK, 2.1);
      drawPolygon(ctx, [[40, 25.5], [48.5, 12.5], [57, 25.5]], '#FF8C94', INK, 2.1);

      ctx.beginPath();
      ctx.rect(20, 22, 24, 33);
      paint(ctx, '#FFF4E6', INK, 2.2);

      drawPolygon(ctx, [[18, 22.5], [32, 8.5], [46, 22.5]], '#9B8CE8', INK, 2.2);

      drawArchWindow(ctx, 13, 39, 5, 6.5, '#8ED6FF', INK, 1.7);
      drawArchWindow(ctx, 46, 39, 5, 6.5, '#8ED6FF', INK, 1.7);
      drawArchWindow(ctx, 29, 35, 6, 7, '#8ED6FF', INK, 1.8);
      drawArchWindow(ctx, 25.5, 55, 13, 16.5, '#C98A5B', INK, 2.1);

      drawLine(ctx, 32, 38.5, 32, 55, '#8F5B36', 1.5);
      drawCircle(ctx, 29.5, 48, 1.1, '#FFD55A', null, 0);
      drawCircle(ctx, 34.5, 48, 1.1, '#FFD55A', null, 0);

      roundRectPath(ctx, 6, 53.5, 52, 5, 2.5);
      paint(ctx, '#7ED687', INK, 2);
    },

    'happy-cupcake': function (ctx) {
      drawPolygon(ctx, [[15, 35], [49, 35], [43.5, 56], [20.5, 56]], '#FFD166', INK, 2.3);
      drawLine(ctx, 23, 36.5, 25.5, 54.5, '#FF9B85', 2.4);
      drawLine(ctx, 32, 36.5, 32, 54.5, '#FF9B85', 2.4);
      drawLine(ctx, 41, 36.5, 38.5, 54.5, '#FF9B85', 2.4);

      drawEllipse(ctx, 32, 34, 20.5, 9, 0, '#FF9EC7', INK, 2.2);
      drawEllipse(ctx, 32, 26, 15.5, 7.8, 0, '#FFB5D5', INK, 2.2);
      drawEllipse(ctx, 32, 19, 9.5, 6.2, 0, '#FFC9E0', INK, 2.2);

      drawLine(ctx, 20, 32, 23, 30.5, '#6EC6FF', 2.6);
      drawLine(ctx, 27, 25, 30, 26.5, '#FFE066', 2.6);
      drawLine(ctx, 38, 24, 41, 22.5, '#7ED687', 2.6);
      drawLine(ctx, 42, 32, 45, 33.5, '#FFE066', 2.6);
      drawLine(ctx, 33, 33, 36, 31.5, '#FFFFFF', 2.6);
      drawLine(ctx, 25, 19, 27.5, 18, '#6EC6FF', 2.4);

      drawQuad(ctx, 32, 8, 34, 3.5, 38.5, 4.5, '#5A8F52', 2);
      drawCircle(ctx, 32, 12.2, 5.2, '#FF5C6C', INK, 2.1);
      drawCircle(ctx, 30.2, 10.6, 1.5, '#FFFFFF', null, 0);

      drawCircle(ctx, 26.5, 45, 2, INK, null, 0);
      drawCircle(ctx, 27.2, 44.3, 0.7, '#FFFFFF', null, 0);
      drawCircle(ctx, 37.5, 45, 2, INK, null, 0);
      drawCircle(ctx, 38.2, 44.3, 0.7, '#FFFFFF', null, 0);
      drawEllipse(ctx, 22.8, 48.2, 2.8, 1.7, 0, '#FF8FA3', null, 0);
      drawEllipse(ctx, 41.2, 48.2, 2.8, 1.7, 0, '#FF8FA3', null, 0);
      drawQuad(ctx, 29, 48.2, 32, 51.5, 35, 48.2, INK, 2);
    },

    'art-palette': function (ctx) {
      ctx.beginPath();
      ctx.moveTo(32, 10);
      ctx.bezierCurveTo(48, 10, 56, 21, 54, 32);
      ctx.bezierCurveTo(53, 38, 47, 38, 45, 42);
      ctx.bezierCurveTo(44, 47, 47, 53, 39, 55);
      ctx.bezierCurveTo(24, 58, 9, 48, 9, 33);
      ctx.bezierCurveTo(9, 18, 19, 10, 32, 10);
      ctx.closePath();
      paint(ctx, '#E9B882', INK, 2.3);

      drawQuad(ctx, 18, 17, 23, 13.5, 28, 13.5, '#F6D6AD', 2.5);
      drawCircle(ctx, 35, 48, 3.6, '#FFFDF7', INK, 2);

      const dabs = [
        [20.5, 22, '#FF6B6B'],
        [32.5, 17.5, '#FFD55A'],
        [44, 23, '#7ED687'],
        [16.5, 34.5, '#6EC6FF'],
        [24.5, 45, '#B39DDB']
      ];
      for (let i = 0; i < dabs.length; i++) {
        drawCircle(ctx, dabs[i][0], dabs[i][1], 4.7, dabs[i][2], INK, 1.8);
        drawCircle(ctx, dabs[i][0] - 1.5, dabs[i][1] - 1.5, 1.2, '#FFFFFF', null, 0);
      }

      ctx.save();
      try {
        ctx.translate(46, 38);
        ctx.rotate((36 * Math.PI) / 180);
        roundRectPath(ctx, -4, -3.2, 21, 6.4, 3.2);
        paint(ctx, '#52B7A8', INK, 2);
        ctx.beginPath();
        ctx.rect(-10, -3.5, 6.5, 7);
        paint(ctx, '#CBD5E1', INK, 1.9);
        ctx.beginPath();
        ctx.moveTo(-10, -3.5);
        ctx.quadraticCurveTo(-17, -3, -19, 0);
        ctx.quadraticCurveTo(-17, 3, -10, 3.5);
        ctx.closePath();
        paint(ctx, '#FF6B6B', INK, 2);
      } finally {
        ctx.restore();
      }
      drawSparkle(ctx, 54, 12, 3.8, '#FFD55A');
    }
  };

  function getCategories() {
    return categories;
  }

  function getCategoryNames() {
    return Object.keys(categories);
  }

  function getCategory(name) {
    return categories[name] || null;
  }

  function getOriginal(svgId) {
    if (typeof svgId !== 'string') return null;
    for (let i = 0; i < ORIGINAL_ITEMS.length; i++) {
      if (ORIGINAL_ITEMS[i].svgId === svgId) {
        return ORIGINAL_ITEMS[i];
      }
    }
    return null;
  }

  function drawOriginal(ctx, svgId, cx, cy, size) {
    if (!ctx || typeof svgId !== 'string') return false;
    const piece = GARDEN_ITEMS.find((item) => item.svgId === svgId);
    if (!piece && !Object.prototype.hasOwnProperty.call(ORIGINAL_RENDERERS, svgId)) {
      return false;
    }
    const renderer = piece ? () => drawParts(ctx, piece.parts) : ORIGINAL_RENDERERS[svgId];
    const s = Number.isFinite(size) && size > 0 ? size : 64;
    const x = Number.isFinite(cx) ? cx : 0;
    const y = Number.isFinite(cy) ? cy : 0;

    ctx.save();
    try {
      ctx.translate(x - s / 2, y - s / 2);
      ctx.scale(s / 64, s / 64);
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      renderer(ctx);
    } finally {
      ctx.restore();
    }
    return true;
  }

  return {
    getCategories,
    getCategoryNames,
    getCategory,
    getOriginal,
    drawOriginal
  };
})();
