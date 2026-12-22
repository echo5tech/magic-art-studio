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

  const categories = {
    originals: {
      label: '✨ Originals',
      items: ORIGINAL_ITEMS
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
    if (!Object.prototype.hasOwnProperty.call(ORIGINAL_RENDERERS, svgId)) {
      return false;
    }
    const renderer = ORIGINAL_RENDERERS[svgId];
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
