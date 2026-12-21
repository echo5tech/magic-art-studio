/**
 * Templates — Coloring template browser and loader
 * Provides SVG-based coloring outlines that kids can color in.
 */
window.Templates = (function () {
  'use strict';

  // Built-in SVG templates (simple black outlines)
  const templates = [
    {
      id: 'butterfly',
      name: 'Butterfly',
      category: 'animals',
      svg: `<svg viewBox="0 0 400 400" xmlns="http://www.w3.org/2000/svg">
        <g fill="none" stroke="#333" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">
          <path d="M200 100 C200 100 120 60 80 100 C40 140 60 200 100 220 C140 240 180 220 200 200"/>
          <path d="M200 100 C200 100 280 60 320 100 C360 140 340 200 300 220 C260 240 220 220 200 200"/>
          <path d="M200 200 C200 200 140 260 120 300 C100 340 140 360 160 340 C180 320 200 280 200 260"/>
          <path d="M200 200 C200 200 260 260 280 300 C300 340 260 360 240 340 C220 320 200 280 200 260"/>
          <line x1="200" y1="80" x2="200" y2="360"/>
          <circle cx="160" cy="140" r="20"/>
          <circle cx="240" cy="140" r="20"/>
          <circle cx="150" cy="280" r="14"/>
          <circle cx="250" cy="280" r="14"/>
          <path d="M185 85 C175 55 165 45 170 40"/>
          <path d="M215 85 C225 55 235 45 230 40"/>
        </g>
      </svg>`
    },
    {
      id: 'house',
      name: 'Cozy House',
      category: 'scenes',
      svg: `<svg viewBox="0 0 400 400" xmlns="http://www.w3.org/2000/svg">
        <g fill="none" stroke="#333" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">
          <rect x="80" y="180" width="240" height="170"/>
          <polygon points="200,60 50,180 350,180"/>
          <rect x="160" y="270" width="60" height="80"/>
          <circle cx="208" cy="315" r="5" fill="#333"/>
          <rect x="100" y="220" width="50" height="50"/>
          <line x1="125" y1="220" x2="125" y2="270"/>
          <line x1="100" y1="245" x2="150" y2="245"/>
          <rect x="250" y="220" width="50" height="50"/>
          <line x1="275" y1="220" x2="275" y2="270"/>
          <line x1="250" y1="245" x2="300" y2="245"/>
          <rect x="280" y="120" width="30" height="60"/>
          <circle cx="200" cy="150" r="15"/>
          <path d="M40 350 L360 350"/>
          <ellipse cx="120" cy="350" rx="30" ry="10"/>
          <path d="M110 345 C110 345 115 320 120 325 C125 330 118 340 125 345"/>
          <ellipse cx="300" cy="350" rx="25" ry="8"/>
          <path d="M295 342 C295 342 300 325 305 328 C308 330 300 340 308 345"/>
        </g>
      </svg>`
    },
    {
      id: 'cat',
      name: 'Cute Cat',
      category: 'animals',
      svg: `<svg viewBox="0 0 400 400" xmlns="http://www.w3.org/2000/svg">
        <g fill="none" stroke="#333" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">
          <ellipse cx="200" cy="230" rx="100" ry="120"/>
          <circle cx="200" cy="160" r="70"/>
          <polygon points="145,105 130,50 170,90"/>
          <polygon points="255,105 270,50 230,90"/>
          <circle cx="175" cy="148" r="10" fill="#333"/>
          <circle cx="225" cy="148" r="10" fill="#333"/>
          <circle cx="178" cy="145" r="3" fill="#fff"/>
          <circle cx="228" cy="145" r="3" fill="#fff"/>
          <ellipse cx="200" cy="175" rx="8" ry="5" fill="#333"/>
          <path d="M200 180 C200 185 195 195 190 195"/>
          <path d="M200 180 C200 185 205 195 210 195"/>
          <line x1="145" y1="170" x2="100" y2="160"/>
          <line x1="145" y1="178" x2="100" y2="180"/>
          <line x1="255" y1="170" x2="300" y2="160"/>
          <line x1="255" y1="178" x2="300" y2="180"/>
          <path d="M170 340 C170 360 150 370 150 370"/>
          <path d="M230 340 C230 360 250 370 250 370"/>
          <path d="M280 280 C310 300 320 340 290 360"/>
        </g>
      </svg>`
    },
    {
      id: 'flower',
      name: 'Pretty Flower',
      category: 'nature',
      svg: `<svg viewBox="0 0 400 400" xmlns="http://www.w3.org/2000/svg">
        <g fill="none" stroke="#333" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">
          <circle cx="200" cy="150" r="25"/>
          <ellipse cx="200" cy="100" rx="22" ry="35"/>
          <ellipse cx="245" cy="120" rx="22" ry="35" transform="rotate(72,200,150)"/>
          <ellipse cx="230" cy="170" rx="22" ry="35" transform="rotate(144,200,150)"/>
          <ellipse cx="170" cy="170" rx="22" ry="35" transform="rotate(216,200,150)"/>
          <ellipse cx="155" cy="120" rx="22" ry="35" transform="rotate(288,200,150)"/>
          <path d="M200 185 C200 185 195 280 200 370"/>
          <path d="M200 250 C200 250 160 230 140 240"/>
          <path d="M200 290 C200 290 240 270 260 280"/>
          <ellipse cx="140" cy="240" rx="25" ry="15" transform="rotate(-20,140,240)"/>
          <ellipse cx="260" cy="280" rx="25" ry="15" transform="rotate(20,260,280)"/>
        </g>
      </svg>`
    },
    {
      id: 'rocket',
      name: 'Space Rocket',
      category: 'space',
      svg: `<svg viewBox="0 0 400 400" xmlns="http://www.w3.org/2000/svg">
        <g fill="none" stroke="#333" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">
          <path d="M200 40 C200 40 160 120 160 250 L240 250 C240 120 200 40 200 40Z"/>
          <circle cx="200" cy="160" r="25"/>
          <rect x="170" y="230" width="60" height="30" rx="5"/>
          <path d="M160 220 C160 220 120 240 110 290 L160 270"/>
          <path d="M240 220 C240 220 280 240 290 290 L240 270"/>
          <path d="M175 280 L175 330 L195 310"/>
          <path d="M225 280 L225 330 L205 310"/>
          <path d="M195 310 L200 350 L205 310"/>
          <circle cx="170" cy="75" r="4" fill="#333"/>
          <circle cx="260" cy="120" r="3" fill="#333"/>
          <circle cx="130" cy="150" r="5" fill="#333"/>
          <circle cx="290" cy="200" r="3" fill="#333"/>
          <circle cx="100" cy="100" r="3" fill="#333"/>
        </g>
      </svg>`
    },
    {
      id: 'fish',
      name: 'Happy Fish',
      category: 'animals',
      svg: `<svg viewBox="0 0 400 400" xmlns="http://www.w3.org/2000/svg">
        <g fill="none" stroke="#333" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">
          <ellipse cx="200" cy="200" rx="130" ry="80"/>
          <path d="M330 200 L370 160 L370 240 Z"/>
          <circle cx="130" cy="185" r="12" fill="#333"/>
          <circle cx="134" cy="182" r="4" fill="#fff"/>
          <path d="M100 210 C110 215 120 215 130 210"/>
          <path d="M150 160 C160 170 180 170 200 160"/>
          <path d="M200 160 C210 170 230 170 250 160"/>
          <path d="M150 240 C160 230 180 230 200 240"/>
          <path d="M200 240 C210 230 230 230 250 240"/>
          <line x1="200" y1="140" x2="200" y2="260"/>
          <path d="M260 180 L280 190 L260 200"/>
          <circle cx="100" cy="120" r="8"/>
          <circle cx="140" cy="100" r="6"/>
          <circle cx="80" cy="140" r="5"/>
          <path d="M60 280 C70 270 90 275 100 285"/>
          <path d="M280 290 C290 280 310 285 320 295"/>
          <path d="M180 300 C190 290 210 295 220 305"/>
        </g>
      </svg>`
    },
    {
      id: 'castle',
      name: 'Magic Castle',
      category: 'fantasy',
      svg: `<svg viewBox="0 0 400 400" xmlns="http://www.w3.org/2000/svg">
        <g fill="none" stroke="#333" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">
          <rect x="120" y="160" width="160" height="200"/>
          <rect x="70" y="200" width="50" height="160"/>
          <rect x="280" y="200" width="50" height="160"/>
          <path d="M70 200 L95 170 L120 200"/>
          <path d="M280 200 L305 170 L330 200"/>
          <rect x="170" y="140" width="60" height="220"/>
          <polygon points="200,60 160,140 240,140"/>
          <rect x="175" y="290" width="50" height="70"/>
          <path d="M175 290 Q200 270 225 290"/>
          <rect x="130" y="200" width="30" height="35" rx="15"/>
          <rect x="240" y="200" width="30" height="35" rx="15"/>
          <rect x="130" y="260" width="30" height="35" rx="15"/>
          <rect x="240" y="260" width="30" height="35" rx="15"/>
          <path d="M70 200 L60 200 L65 190 L70 200 L75 190 L80 200 L85 190 L90 200 L95 190 L100 200 L105 190 L110 200 L115 190 L120 200"/>
          <path d="M280 200 L270 200 L275 190 L280 200 L285 190 L290 200 L295 190 L300 200 L305 190 L310 200 L315 190 L320 200 L325 190 L330 200"/>
          <path d="M120 160 L110 160 L115 150 L120 160 L130 150 L140 160 L150 150 L160 160"/>
          <path d="M240 160 L250 150 L260 160 L270 150 L280 160"/>
          <circle cx="200" cy="105" r="8"/>
          <line x1="192" y1="105" x2="208" y2="105"/>
          <line x1="200" y1="97" x2="200" y2="113"/>
        </g>
      </svg>`
    },
    {
      id: 'mandala1',
      name: 'Simple Mandala',
      category: 'patterns',
      svg: `<svg viewBox="0 0 400 400" xmlns="http://www.w3.org/2000/svg">
        <g fill="none" stroke="#333" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <circle cx="200" cy="200" r="25"/>
          <circle cx="200" cy="200" r="60"/>
          <circle cx="200" cy="200" r="100"/>
          <circle cx="200" cy="200" r="150"/>
          ${Array.from({length: 8}, (_, i) => {
            const angle = (i * 45) * Math.PI / 180;
            const x1 = 200 + 25 * Math.cos(angle);
            const y1 = 200 + 25 * Math.sin(angle);
            const x2 = 200 + 150 * Math.cos(angle);
            const y2 = 200 + 150 * Math.sin(angle);
            return `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"/>`;
          }).join('')}
          ${Array.from({length: 8}, (_, i) => {
            const angle = (i * 45) * Math.PI / 180;
            const cx = 200 + 80 * Math.cos(angle);
            const cy = 200 + 80 * Math.sin(angle);
            return `<circle cx="${cx}" cy="${cy}" r="15"/>`;
          }).join('')}
          ${Array.from({length: 16}, (_, i) => {
            const angle = (i * 22.5) * Math.PI / 180;
            const cx = 200 + 130 * Math.cos(angle);
            const cy = 200 + 130 * Math.sin(angle);
            return `<circle cx="${cx}" cy="${cy}" r="10"/>`;
          }).join('')}
        </g>
      </svg>`
    },
    {
      id: 'rainbow-scene',
      name: 'Rainbow Scene',
      category: 'scenes',
      svg: `<svg viewBox="0 0 400 400" xmlns="http://www.w3.org/2000/svg">
        <g fill="none" stroke="#333" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">
          <path d="M50 300 Q200 50 350 300"/>
          <path d="M70 300 Q200 75 330 300"/>
          <path d="M90 300 Q200 100 310 300"/>
          <path d="M110 300 Q200 125 290 300"/>
          <path d="M130 300 Q200 150 270 300"/>
          <circle cx="80" cy="100" r="40"/>
          <line x1="80" y1="50" x2="80" y2="35"/>
          <line x1="80" y1="150" x2="80" y2="165"/>
          <line x1="30" y1="100" x2="15" y2="100"/>
          <line x1="130" y1="100" x2="145" y2="100"/>
          <line x1="45" y1="65" x2="35" y2="55"/>
          <line x1="115" y1="65" x2="125" y2="55"/>
          <line x1="45" y1="135" x2="35" y2="145"/>
          <line x1="115" y1="135" x2="125" y2="145"/>
          <path d="M220 80 C230 60 260 60 270 80 C280 60 310 60 310 85 C310 110 270 130 265 135 C260 130 220 110 220 85Z"/>
          <path d="M20 300 L380 300"/>
          <path d="M30 300 C30 300 50 280 70 300"/>
          <path d="M70 300 C70 300 100 270 130 300"/>
          <path d="M130 300 C130 300 160 280 190 300"/>
          <path d="M250 300 C250 300 280 270 310 300"/>
          <path d="M310 300 C310 300 340 280 370 300"/>
        </g>
      </svg>`
    },
    {
      id: 'star-pattern',
      name: 'Star Pattern',
      category: 'patterns',
      svg: `<svg viewBox="0 0 400 400" xmlns="http://www.w3.org/2000/svg">
        <g fill="none" stroke="#333" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
          ${generateStar(200, 200, 80, 35, 5)}
          ${generateStar(200, 200, 130, 100, 5)}
          ${generateStar(100, 100, 30, 13, 5)}
          ${generateStar(300, 100, 30, 13, 5)}
          ${generateStar(100, 300, 30, 13, 5)}
          ${generateStar(300, 300, 30, 13, 5)}
          ${generateStar(200, 60, 20, 9, 5)}
          ${generateStar(200, 340, 20, 9, 5)}
          ${generateStar(60, 200, 20, 9, 5)}
          ${generateStar(340, 200, 20, 9, 5)}
          <circle cx="200" cy="200" r="160"/>
          <circle cx="200" cy="200" r="20"/>
        </g>
      </svg>`
    },
    {
      id: 'trex',
      name: 'T-Rex',
      category: 'animals',
      svg: `<svg viewBox="0 0 400 400" xmlns="http://www.w3.org/2000/svg">
        <g fill="none" stroke="#333" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">
          <circle cx="240" cy="70" r="5" fill="#333"/>
          <path d="M150 100 Q150 50 200 50 Q280 50 280 100 Q280 150 220 150 L220 200 Q250 200 250 280 L200 280 L200 200 Q150 200 150 250 L100 250 Q100 150 150 150 Z"/>
          <path d="M220 70 Q250 70 250 90"/>
          <path d="M180 150 Q170 170 190 170"/>
        </g>
      </svg>`
    },
    {
      id: 'unicorn',
      name: 'Unicorn',
      category: 'fantasy',
      svg: `<svg viewBox="0 0 400 400" xmlns="http://www.w3.org/2000/svg">
        <g fill="none" stroke="#333" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">
          <circle cx="180" cy="120" r="8" fill="#333"/>
          <circle cx="220" cy="120" r="8" fill="#333"/>
          <polygon points="200,50 180,10 220,10"/>
          <path d="M150 250 Q120 150 150 100 Q200 50 250 100 Q280 150 250 250 Z"/>
          <path d="M200 50 L180 20 L220 20 Z"/>
          <path d="M160 100 Q140 80 160 60 Z"/>
          <path d="M240 100 Q260 80 240 60 Z"/>
        </g>
      </svg>`
    },
    {
      id: 'train',
      name: 'Train',
      category: 'vehicles',
      svg: `<svg viewBox="0 0 400 400" xmlns="http://www.w3.org/2000/svg">
        <g fill="none" stroke="#333" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">
          <circle cx="110" cy="235" r="15"/>
          <circle cx="190" cy="235" r="15"/>
          <circle cx="230" cy="235" r="15"/>
          <line x1="100" y1="170" x2="130" y2="170"/>
          <line x1="100" y1="190" x2="130" y2="190"/>
          <path d="M50 250 L350 250"/>
          <path d="M80 150 L150 150 L150 220 L80 220 Z"/>
          <path d="M150 180 L250 180 L250 220 L150 220 Z"/>
          <path d="M210 130 L240 130 L240 180 L210 180 Z"/>
        </g>
      </svg>`
    },
    {
      id: 'racecar',
      name: 'Race Car',
      category: 'vehicles',
      svg: `<svg viewBox="0 0 400 400" xmlns="http://www.w3.org/2000/svg">
        <g fill="none" stroke="#333" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">
          <circle cx="100" cy="250" r="30"/>
          <circle cx="280" cy="250" r="30"/>
          <circle cx="100" cy="250" r="10"/>
          <circle cx="280" cy="250" r="10"/>
          <path d="M50 200 Q50 150 120 150 L200 150 Q250 150 300 200 L350 200 Q370 200 370 220 L370 250 L50 250 Z"/>
          <path d="M120 150 Q150 100 220 100 L250 150 Z"/>
        </g>
      </svg>`
    },
    {
      id: 'airplane',
      name: 'Airplane',
      category: 'vehicles',
      svg: `<svg viewBox="0 0 400 400" xmlns="http://www.w3.org/2000/svg">
        <g fill="none" stroke="#333" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">
          <circle cx="120" cy="180" r="10"/>
          <circle cx="160" cy="180" r="10"/>
          <circle cx="200" cy="180" r="10"/>
          <circle cx="240" cy="180" r="10"/>
          <path d="M100 200 L300 200 Q350 200 350 180 Q350 160 300 160 L100 160 Q50 160 50 180 Q50 200 100 200 Z"/>
          <path d="M200 160 L150 80 L250 80 Z"/>
          <path d="M200 200 L150 280 L250 280 Z"/>
          <path d="M300 160 L320 120 L350 120 Z"/>
        </g>
      </svg>`
    },
    {
      id: 'mermaid',
      name: 'Mermaid',
      category: 'fantasy',
      svg: `<svg viewBox="0 0 400 400" xmlns="http://www.w3.org/2000/svg">
        <g fill="none" stroke="#333" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">
          <circle cx="190" cy="120" r="5" fill="#333"/>
          <circle cx="210" cy="120" r="5" fill="#333"/>
          <path d="M200 150 Q150 150 150 250 Q150 320 200 350 Q250 320 250 250 Q250 150 200 150 Z"/>
          <path d="M200 350 Q150 380 120 350 Q180 320 200 350"/>
          <path d="M200 350 Q250 380 280 350 Q220 320 200 350"/>
          <path d="M170 150 Q170 100 200 100 Q230 100 230 150 Z"/>
        </g>
      </svg>`
    },
    {
      id: 'icecream',
      name: 'Ice Cream Cone',
      category: 'food',
      svg: `<svg viewBox="0 0 400 400" xmlns="http://www.w3.org/2000/svg">
        <g fill="none" stroke="#333" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">
          <circle cx="200" cy="60" r="20"/>
          <polygon points="160,220 240,220"/>
          <polygon points="170,250 230,250"/>
          <polygon points="180,280 220,280"/>
          <polygon points="190,310 210,310"/>
          <polygon points="160,200 200,350"/>
          <polygon points="240,200 200,350"/>
          <path d="M150 200 L250 200 L200 350 Z"/>
          <path d="M140 180 Q140 130 200 130 Q260 130 260 180 Q280 200 250 200 L150 200 Q120 200 140 180 Z"/>
          <path d="M160 130 Q160 80 200 80 Q240 80 240 130 Z"/>
        </g>
      </svg>`
    },
    {
      id: 'pirateship',
      name: 'Pirate Ship',
      category: 'vehicles',
      svg: `<svg viewBox="0 0 400 400" xmlns="http://www.w3.org/2000/svg">
        <g fill="none" stroke="#333" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">
          <circle cx="150" cy="280" r="15"/>
          <circle cx="200" cy="280" r="15"/>
          <circle cx="250" cy="280" r="15"/>
          <polygon points="200,50 240,60 200,70"/>
          <path d="M50 250 L350 250 L300 320 L100 320 Z"/>
          <path d="M200 250 L200 50"/>
          <path d="M120 250 L120 100"/>
          <path d="M280 250 L280 150"/>
          <path d="M200 80 Q150 80 150 150 Q250 150 250 80 Z"/>
          <path d="M120 120 Q80 120 80 180 Q160 180 160 120 Z"/>
        </g>
      </svg>`
    },
    {
      id: 'teddy',
      name: 'Teddy Bear',
      category: 'animals',
      svg: `<svg viewBox="0 0 400 400" xmlns="http://www.w3.org/2000/svg">
        <g fill="none" stroke="#333" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">
          <circle cx="160" cy="190" r="10" fill="#333"/>
          <circle cx="240" cy="190" r="10" fill="#333"/>
          <circle cx="200" cy="220" r="15"/>
          <polygon points="200,235 200,255"/>
          <path d="M150 250 Q100 250 100 320 Q100 380 200 380 Q300 380 300 320 Q300 250 250 250 Z"/>
          <path d="M150 150 Q100 150 100 220 Q100 280 200 280 Q300 280 300 220 Q300 150 250 150 Z"/>
          <path d="M120 150 Q80 100 120 70 Q160 100 150 150 Z"/>
          <path d="M280 150 Q320 100 280 70 Q240 100 250 150 Z"/>
        </g>
      </svg>`
    },
    {
      id: 'robot',
      name: 'Robot',
      category: 'fantasy',
      svg: `<svg viewBox="0 0 400 400" xmlns="http://www.w3.org/2000/svg">
        <g fill="none" stroke="#333" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">
          <circle cx="200" cy="40" r="10"/>
          <circle cx="170" cy="120" r="15"/>
          <circle cx="230" cy="120" r="15"/>
          <circle cx="200" cy="250" r="20"/>
          <circle cx="160" cy="300" r="10"/>
          <circle cx="200" cy="300" r="10"/>
          <circle cx="240" cy="300" r="10"/>
          <polygon points="170,150 230,150"/>
          <path d="M120 200 L280 200 L280 350 L120 350 Z"/>
          <path d="M140 80 L260 80 L260 180 L140 180 Z"/>
          <path d="M200 50 L200 80"/>
          <path d="M80 220 L120 220 L120 260 L80 260 Z"/>
          <path d="M280 220 L320 220 L320 260 L280 260 Z"/>
        </g>
      </svg>`
    },
    {
      id: 'dragon',
      name: 'Dragon',
      category: 'fantasy',
      svg: `<svg viewBox="0 0 400 400" xmlns="http://www.w3.org/2000/svg">
        <g fill="none" stroke="#333" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">
          <circle cx="210" cy="80" r="5" fill="#333"/>
          <circle cx="230" cy="80" r="5" fill="#333"/>
          <path d="M100 250 Q100 150 200 150 Q300 150 300 250 Z"/>
          <path d="M200 150 Q150 50 200 50 Q250 50 250 100 Q300 100 250 150 Z"/>
          <path d="M100 250 Q50 200 100 150"/>
          <path d="M300 250 Q350 200 300 150"/>
          <path d="M150 150 L120 100 L160 120 Z"/>
          <path d="M250 150 L280 100 L240 120 Z"/>
        </g>
      </svg>`
    },
    {
      id: 'barn',
      name: 'Farm Barn',
      category: 'scenes',
      svg: `<svg viewBox="0 0 400 400" xmlns="http://www.w3.org/2000/svg">
        <g fill="none" stroke="#333" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">
          <polygon points="150,250 250,350"/>
          <polygon points="250,250 150,350"/>
          <polygon points="100,220 150,220"/>
          <polygon points="250,220 300,220"/>
          <path d="M100 200 L300 200 L300 350 L100 350 Z"/>
          <path d="M100 200 L150 100 L250 100 L300 200 Z"/>
          <path d="M150 350 L150 250 L250 250 L250 350 Z"/>
          <path d="M320 150 L380 150 L380 350 L320 350 Z"/>
          <path d="M320 150 Q350 100 380 150 Z"/>
        </g>
      </svg>`
    },
    {
      id: 'owl',
      name: 'Owl',
      category: 'animals',
      svg: `<svg viewBox="0 0 400 400" xmlns="http://www.w3.org/2000/svg">
        <g fill="none" stroke="#333" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">
          <circle cx="160" cy="120" r="30"/>
          <circle cx="240" cy="120" r="30"/>
          <circle cx="160" cy="120" r="10" fill="#333"/>
          <circle cx="240" cy="120" r="10" fill="#333"/>
          <ellipse cx="200" cy="165" rx="10" ry="15"/>
          <path d="M120 150 Q120 50 200 50 Q280 50 280 150 L280 250 Q280 350 200 350 Q120 350 120 250 Z"/>
          <path d="M120 50 Q100 20 140 50 Z"/>
          <path d="M280 50 Q300 20 260 50 Z"/>
          <path d="M120 200 Q80 200 80 250 Q80 300 120 300 Z"/>
          <path d="M280 200 Q320 200 320 250 Q320 300 280 300 Z"/>
        </g>
      </svg>`
    },
    {
      id: 'puppy',
      name: 'Puppy',
      category: 'animals',
      svg: `<svg viewBox="0 0 400 400" xmlns="http://www.w3.org/2000/svg">
        <g fill="none" stroke="#333" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">
          <circle cx="160" cy="170" r="12" fill="#333"/>
          <circle cx="240" cy="170" r="12" fill="#333"/>
          <circle cx="200" cy="210" r="15"/>
          <polygon points="200,225 200,250"/>
          <path d="M120 200 Q120 100 200 100 Q280 100 280 200 Q280 300 200 300 Q120 300 120 200 Z"/>
          <path d="M120 150 Q50 100 80 250 Q100 280 140 220 Z"/>
          <path d="M280 150 Q350 100 320 250 Q300 280 260 220 Z"/>
        </g>
      </svg>`
    },
    {
      id: 'turtle',
      name: 'Turtle',
      category: 'animals',
      svg: `<svg viewBox="0 0 400 400" xmlns="http://www.w3.org/2000/svg">
        <g fill="none" stroke="#333" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">
          <circle cx="340" cy="215" r="4" fill="#333"/>
          <polygon points="150,150 150,250"/>
          <polygon points="200,150 200,250"/>
          <polygon points="250,150 250,250"/>
          <polygon points="100,200 300,200"/>
          <path d="M100 250 Q100 150 200 150 Q300 150 300 250 Z"/>
          <path d="M300 250 Q350 250 350 200 Q380 200 380 230 Q380 280 300 280 Z"/>
          <path d="M100 250 Q50 250 50 280 Z"/>
          <path d="M120 250 Q120 300 160 300 Z"/>
          <path d="M240 250 Q240 300 280 300 Z"/>
          <path d="M50 250 L350 250"/>
        </g>
      </svg>`
    },
    {
      id: 'alien',
      name: 'Space Alien',
      category: 'fantasy',
      svg: `<svg viewBox="0 0 400 400" xmlns="http://www.w3.org/2000/svg">
        <g fill="none" stroke="#333" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">
          <circle cx="100" cy="280" r="10"/>
          <circle cx="200" cy="280" r="10"/>
          <circle cx="300" cy="280" r="10"/>
          <circle cx="180" cy="160" r="8" fill="#333"/>
          <circle cx="220" cy="160" r="8" fill="#333"/>
          <polygon points="200,120 200,80"/>
          <path d="M100 250 L300 250 Q350 250 350 280 Q350 310 300 310 L100 310 Q50 310 50 280 Q50 250 100 250 Z"/>
          <path d="M120 250 Q120 150 200 150 Q280 150 280 250 Z"/>
          <path d="M160 200 Q160 120 200 120 Q240 120 240 200 Z"/>
        </g>
      </svg>`
    },
    {
      id: 'pizza',
      name: 'Pizza Slice',
      category: 'food',
      svg: `<svg viewBox="0 0 400 400" xmlns="http://www.w3.org/2000/svg">
        <g fill="none" stroke="#333" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">
          <circle cx="150" cy="150" r="20"/>
          <circle cx="220" cy="180" r="25"/>
          <circle cx="180" cy="250" r="20"/>
          <circle cx="250" cy="120" r="15"/>
          <path d="M100 100 L300 100 L200 350 Z"/>
          <path d="M90 80 Q200 60 310 80 L300 100 L100 100 Z"/>
        </g>
      </svg>`
    },
    {
      id: 'balloon',
      name: 'Hot Air Balloon',
      category: 'vehicles',
      svg: `<svg viewBox="0 0 400 400" xmlns="http://www.w3.org/2000/svg">
        <g fill="none" stroke="#333" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">
          <polygon points="170,280 180,320"/>
          <polygon points="230,280 220,320"/>
          <polygon points="150,65 150,250"/>
          <polygon points="250,65 250,250"/>
          <polygon points="200,50 200,280"/>
          <path d="M100 150 Q100 50 200 50 Q300 50 300 150 Q300 250 230 280 L170 280 Q100 250 100 150 Z"/>
          <path d="M180 320 L220 320 L220 360 L180 360 Z"/>
        </g>
      </svg>`
    },
    {
      id: 'snowman',
      name: 'Snowman',
      category: 'scenes',
      svg: `<svg viewBox="0 0 400 400" xmlns="http://www.w3.org/2000/svg">
        <g fill="none" stroke="#333" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">
          <circle cx="200" cy="320" r="70"/>
          <circle cx="200" cy="200" r="50"/>
          <circle cx="200" cy="120" r="35"/>
          <circle cx="185" cy="110" r="5" fill="#333"/>
          <circle cx="215" cy="110" r="5" fill="#333"/>
          <circle cx="200" cy="180" r="6"/>
          <circle cx="200" cy="200" r="6"/>
          <circle cx="200" cy="220" r="6"/>
          <circle cx="200" cy="290" r="8"/>
          <circle cx="200" cy="320" r="8"/>
          <circle cx="200" cy="350" r="8"/>
          <ellipse cx="212" cy="124" rx="15" ry="5" transform="rotate(15 212 124)"/>
          <path d="M170 120 L230 120 L220 50 L180 50 Z"/>
          <path d="M150 120 L250 120"/>
          <path d="M120 200 Q50 150 80 120"/>
          <path d="M280 200 Q350 150 320 120"/>
        </g>
      </svg>`
    },
    {
      id: 'tree',
      name: 'Apple Tree',
      category: 'nature',
      svg: `<svg viewBox="0 0 400 400" xmlns="http://www.w3.org/2000/svg">
        <g fill="none" stroke="#333" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">
          <circle cx="150" cy="120" r="15"/>
          <circle cx="250" cy="150" r="15"/>
          <circle cx="200" cy="100" r="15"/>
          <circle cx="120" cy="180" r="15"/>
          <circle cx="280" cy="120" r="15"/>
          <path d="M180 350 L180 250 Q100 250 80 200 Q50 150 100 100 Q150 50 200 50 Q250 50 300 100 Q350 150 320 200 Q300 250 220 250 L220 350 Z"/>
        </g>
      </svg>`
    },
    {
      id: 'submarine',
      name: 'Submarine',
      category: 'vehicles',
      svg: `<svg viewBox="0 0 400 400" xmlns="http://www.w3.org/2000/svg">
        <g fill="none" stroke="#333" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">
          <circle cx="140" cy="230" r="15"/>
          <circle cx="200" cy="230" r="15"/>
          <circle cx="260" cy="230" r="15"/>
          <path d="M100 200 L300 200 Q350 200 350 230 Q350 260 300 260 L100 260 Q50 260 50 230 Q50 200 100 200 Z"/>
          <path d="M180 200 L180 150 L220 150 L220 200 Z"/>
          <path d="M200 150 L200 100 L230 100"/>
          <path d="M350 230 L380 210 L380 250 Z"/>
        </g>
      </svg>`
    },
    {
      id: 'crown',
      name: 'Princess Crown',
      category: 'fantasy',
      svg: `<svg viewBox="0 0 400 400" xmlns="http://www.w3.org/2000/svg">
        <g fill="none" stroke="#333" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">
          <circle cx="200" cy="100" r="15"/>
          <circle cx="50" cy="150" r="15"/>
          <circle cx="350" cy="150" r="15"/>
          <circle cx="200" cy="250" r="20"/>
          <circle cx="140" cy="260" r="15"/>
          <circle cx="260" cy="260" r="15"/>
          <path d="M80 300 L320 300 L350 150 L260 220 L200 100 L140 220 L50 150 Z"/>
          <path d="M80 300 L80 330 L320 330 L320 300 Z"/>
        </g>
      </svg>`
    },
    {
      id: 'firetruck',
      name: 'Fire Truck',
      category: 'vehicles',
      svg: `<svg viewBox="0 0 400 400" xmlns="http://www.w3.org/2000/svg">
        <g fill="none" stroke="#333" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">
          <circle cx="120" cy="250" r="30"/>
          <circle cx="280" cy="250" r="30"/>
          <circle cx="120" cy="250" r="10"/>
          <circle cx="280" cy="250" r="10"/>
          <path d="M50 250 L350 250 L350 150 L250 150 L250 100 L50 100 Z"/>
          <path d="M260 160 L340 160 L340 200 L260 200 Z"/>
          <path d="M60 120 L240 120 L240 140 L60 140 Z"/>
          <path d="M60 160 L240 160 L240 180 L60 180 Z"/>
          <path d="M300 100 L320 100 L320 150 L300 150 Z"/>
        </g>
      </svg>`
    },
    {
      id: 'sunclouds',
      name: 'Sun and Clouds',
      category: 'nature',
      svg: `<svg viewBox="0 0 400 400" xmlns="http://www.w3.org/2000/svg">
        <g fill="none" stroke="#333" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">
          <circle cx="150" cy="100" r="50"/>
          <polygon points="150,30 150,10"/>
          <polygon points="150,170 150,190"/>
          <polygon points="80,100 60,100"/>
          <polygon points="220,100 240,100"/>
          <polygon points="100,50 85,35"/>
          <polygon points="200,150 215,165"/>
          <polygon points="100,150 85,165"/>
          <polygon points="200,50 215,35"/>
          <path d="M200 200 Q200 150 250 150 Q300 150 300 200 Q350 200 350 250 Q350 300 300 300 L150 300 Q100 300 100 250 Q100 200 150 200 Q150 150 200 200 Z"/>
        </g>
      </svg>`
    },
    {
      id: 'wand',
      name: 'Magic Wand',
      category: 'fantasy',
      svg: `<svg viewBox="0 0 400 400" xmlns="http://www.w3.org/2000/svg">
        <g fill="none" stroke="#333" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">
          <polygon points="100,80 120,100"/>
          <polygon points="80,100 100,120"/>
          <polygon points="280,80 300,100"/>
          <polygon points="300,80 280,100"/>
          <polygon points="100,200 120,220"/>
          <polygon points="120,200 100,220"/>
          <path d="M180 150 L150 350 L200 350 L220 150 Z"/>
          <path d="M200 50 L220 110 L280 120 L230 150 L240 210 L200 180 L160 210 L170 150 L120 120 L180 110 Z"/>
        </g>
      </svg>`
    }
  ];

  // Helper to generate a star polygon SVG path
  function generateStar(cx, cy, outerR, innerR, points) {
    let path = 'M';
    for (let i = 0; i < points * 2; i++) {
      const r = i % 2 === 0 ? outerR : innerR;
      const angle = (i * Math.PI / points) - Math.PI / 2;
      const x = cx + r * Math.cos(angle);
      const y = cy + r * Math.sin(angle);
      path += `${x.toFixed(1)},${y.toFixed(1)} `;
      if (i === 0) path += 'L';
    }
    path += 'Z';
    return `<path d="${path}"/>`;
  }

  /**
   * Get all templates.
   */
  function getAll() {
    return templates;
  }

  /**
   * Get a template by ID.
   */
  function getById(id) {
    return templates.find(t => t.id === id) || null;
  }

  /**
   * Render a template's SVG onto a canvas context.
   */
  function renderToCanvas(templateId, ctx, width, height) {
    const template = getById(templateId);
    if (!template) return Promise.reject('Template not found');

    return new Promise((resolve, reject) => {
      const svgBlob = new Blob([template.svg], { type: 'image/svg+xml' });
      const url = URL.createObjectURL(svgBlob);
      const img = new Image();

      img.onload = () => {
        const scale = Math.min(width / img.width, height / img.height);
        const w = img.width * scale, h = img.height * scale;
        ctx.drawImage(img, (width - w) / 2, (height - h) / 2, w, h);
        URL.revokeObjectURL(url);
        resolve();
      };

      img.onerror = () => {
        URL.revokeObjectURL(url);
        reject('Failed to load template');
      };

      img.src = url;
    });
  }

  /**
   * Render template browser grid.
   */
  function renderBrowser(container, onSelect) {
    container.innerHTML = '';

    templates.forEach((template) => {
      const item = document.createElement('button');
      item.type = 'button';
      item.setAttribute('aria-label', template.name);
      item.className = 'template-item';
      item.title = template.name;
      item.innerHTML = `
        <div class="template-item__preview">${template.svg}</div>
        <div class="template-item__label">${template.name}</div>
      `;

      item.addEventListener('click', () => {
        if (onSelect) onSelect(template);
      });

      container.appendChild(item);
    });
  }

  return {
    getAll,
    getById,
    renderToCanvas,
    renderBrowser
  };
})();
