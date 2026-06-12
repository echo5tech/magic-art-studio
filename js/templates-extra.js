const extraTemplates = [
  {
    "id": "trex",
    "name": "T-Rex",
    "category": "animals",
    "svg": "<svg viewBox=\"0 0 400 400\" xmlns=\"http://www.w3.org/2000/svg\">\n        <g fill=\"none\" stroke=\"#333\" stroke-width=\"3\" stroke-linecap=\"round\" stroke-linejoin=\"round\">\n          <circle cx=\"240\" cy=\"70\" r=\"5\" fill=\"#333\"/>\n          <path d=\"M150 100 Q150 50 200 50 Q280 50 280 100 Q280 150 220 150 L220 200 Q250 200 250 280 L200 280 L200 200 Q150 200 150 250 L100 250 Q100 150 150 150 Z\"/>\n          <path d=\"M220 70 Q250 70 250 90\"/>\n          <path d=\"M180 150 Q170 170 190 170\"/>\n        </g>\n      </svg>"
  },
  {
    "id": "unicorn",
    "name": "Unicorn",
    "category": "fantasy",
    "svg": "<svg viewBox=\"0 0 400 400\" xmlns=\"http://www.w3.org/2000/svg\">\n        <g fill=\"none\" stroke=\"#333\" stroke-width=\"3\" stroke-linecap=\"round\" stroke-linejoin=\"round\">\n          <circle cx=\"180\" cy=\"120\" r=\"8\" fill=\"#333\"/>\n          <circle cx=\"220\" cy=\"120\" r=\"8\" fill=\"#333\"/>\n          <polygon points=\"200,50 180,10 220,10\"/>\n          <path d=\"M150 250 Q120 150 150 100 Q200 50 250 100 Q280 150 250 250 Z\"/>\n          <path d=\"M200 50 L180 20 L220 20 Z\"/>\n          <path d=\"M160 100 Q140 80 160 60 Z\"/>\n          <path d=\"M240 100 Q260 80 240 60 Z\"/>\n        </g>\n      </svg>"
  },
  {
    "id": "train",
    "name": "Train",
    "category": "vehicles",
    "svg": "<svg viewBox=\"0 0 400 400\" xmlns=\"http://www.w3.org/2000/svg\">\n        <g fill=\"none\" stroke=\"#333\" stroke-width=\"3\" stroke-linecap=\"round\" stroke-linejoin=\"round\">\n          <circle cx=\"110\" cy=\"235\" r=\"15\"/>\n          <circle cx=\"190\" cy=\"235\" r=\"15\"/>\n          <circle cx=\"230\" cy=\"235\" r=\"15\"/>\n          <line x1=\"100\" y1=\"170\" x2=\"130\" y2=\"170\"/>\n          <line x1=\"100\" y1=\"190\" x2=\"130\" y2=\"190\"/>\n          <path d=\"M50 250 L350 250\"/>\n          <path d=\"M80 150 L150 150 L150 220 L80 220 Z\"/>\n          <path d=\"M150 180 L250 180 L250 220 L150 220 Z\"/>\n          <path d=\"M210 130 L240 130 L240 180 L210 180 Z\"/>\n        </g>\n      </svg>"
  },
  {
    "id": "racecar",
    "name": "Race Car",
    "category": "vehicles",
    "svg": "<svg viewBox=\"0 0 400 400\" xmlns=\"http://www.w3.org/2000/svg\">\n        <g fill=\"none\" stroke=\"#333\" stroke-width=\"3\" stroke-linecap=\"round\" stroke-linejoin=\"round\">\n          <circle cx=\"100\" cy=\"250\" r=\"30\"/>\n          <circle cx=\"280\" cy=\"250\" r=\"30\"/>\n          <circle cx=\"100\" cy=\"250\" r=\"10\"/>\n          <circle cx=\"280\" cy=\"250\" r=\"10\"/>\n          <path d=\"M50 200 Q50 150 120 150 L200 150 Q250 150 300 200 L350 200 Q370 200 370 220 L370 250 L50 250 Z\"/>\n          <path d=\"M120 150 Q150 100 220 100 L250 150 Z\"/>\n        </g>\n      </svg>"
  },
  {
    "id": "airplane",
    "name": "Airplane",
    "category": "vehicles",
    "svg": "<svg viewBox=\"0 0 400 400\" xmlns=\"http://www.w3.org/2000/svg\">\n        <g fill=\"none\" stroke=\"#333\" stroke-width=\"3\" stroke-linecap=\"round\" stroke-linejoin=\"round\">\n          <circle cx=\"120\" cy=\"180\" r=\"10\"/>\n          <circle cx=\"160\" cy=\"180\" r=\"10\"/>\n          <circle cx=\"200\" cy=\"180\" r=\"10\"/>\n          <circle cx=\"240\" cy=\"180\" r=\"10\"/>\n          <path d=\"M100 200 L300 200 Q350 200 350 180 Q350 160 300 160 L100 160 Q50 160 50 180 Q50 200 100 200 Z\"/>\n          <path d=\"M200 160 L150 80 L250 80 Z\"/>\n          <path d=\"M200 200 L150 280 L250 280 Z\"/>\n          <path d=\"M300 160 L320 120 L350 120 Z\"/>\n        </g>\n      </svg>"
  },
  {
    "id": "mermaid",
    "name": "Mermaid",
    "category": "fantasy",
    "svg": "<svg viewBox=\"0 0 400 400\" xmlns=\"http://www.w3.org/2000/svg\">\n        <g fill=\"none\" stroke=\"#333\" stroke-width=\"3\" stroke-linecap=\"round\" stroke-linejoin=\"round\">\n          <circle cx=\"190\" cy=\"120\" r=\"5\" fill=\"#333\"/>\n          <circle cx=\"210\" cy=\"120\" r=\"5\" fill=\"#333\"/>\n          <path d=\"M200 150 Q150 150 150 250 Q150 320 200 350 Q250 320 250 250 Q250 150 200 150 Z\"/>\n          <path d=\"M200 350 Q150 380 120 350 Q180 320 200 350\"/>\n          <path d=\"M200 350 Q250 380 280 350 Q220 320 200 350\"/>\n          <path d=\"M170 150 Q170 100 200 100 Q230 100 230 150 Z\"/>\n        </g>\n      </svg>"
  },
  {
    "id": "icecream",
    "name": "Ice Cream Cone",
    "category": "food",
    "svg": "<svg viewBox=\"0 0 400 400\" xmlns=\"http://www.w3.org/2000/svg\">\n        <g fill=\"none\" stroke=\"#333\" stroke-width=\"3\" stroke-linecap=\"round\" stroke-linejoin=\"round\">\n          <circle cx=\"200\" cy=\"60\" r=\"20\"/>\n          <polygon points=\"[160, 220, 240, 220]\"/>\n          <polygon points=\"[170, 250, 230, 250]\"/>\n          <polygon points=\"[180, 280, 220, 280]\"/>\n          <polygon points=\"[190, 310, 210, 310]\"/>\n          <polygon points=\"[160, 200, 200, 350]\"/>\n          <polygon points=\"[240, 200, 200, 350]\"/>\n          <path d=\"M150 200 L250 200 L200 350 Z\"/>\n          <path d=\"M140 180 Q140 130 200 130 Q260 130 260 180 Q280 200 250 200 L150 200 Q120 200 140 180 Z\"/>\n          <path d=\"M160 130 Q160 80 200 80 Q240 80 240 130 Z\"/>\n        </g>\n      </svg>"
  },
  {
    "id": "pirateship",
    "name": "Pirate Ship",
    "category": "vehicles",
    "svg": "<svg viewBox=\"0 0 400 400\" xmlns=\"http://www.w3.org/2000/svg\">\n        <g fill=\"none\" stroke=\"#333\" stroke-width=\"3\" stroke-linecap=\"round\" stroke-linejoin=\"round\">\n          <circle cx=\"150\" cy=\"280\" r=\"15\"/>\n          <circle cx=\"200\" cy=\"280\" r=\"15\"/>\n          <circle cx=\"250\" cy=\"280\" r=\"15\"/>\n          <polygon points=\"200,50 240,60 200,70\"/>\n          <path d=\"M50 250 L350 250 L300 320 L100 320 Z\"/>\n          <path d=\"M200 250 L200 50\"/>\n          <path d=\"M120 250 L120 100\"/>\n          <path d=\"M280 250 L280 150\"/>\n          <path d=\"M200 80 Q150 80 150 150 Q250 150 250 80 Z\"/>\n          <path d=\"M120 120 Q80 120 80 180 Q160 180 160 120 Z\"/>\n        </g>\n      </svg>"
  },
  {
    "id": "teddy",
    "name": "Teddy Bear",
    "category": "animals",
    "svg": "<svg viewBox=\"0 0 400 400\" xmlns=\"http://www.w3.org/2000/svg\">\n        <g fill=\"none\" stroke=\"#333\" stroke-width=\"3\" stroke-linecap=\"round\" stroke-linejoin=\"round\">\n          <circle cx=\"160\" cy=\"190\" r=\"10\" fill=\"#333\"/>\n          <circle cx=\"240\" cy=\"190\" r=\"10\" fill=\"#333\"/>\n          <circle cx=\"200\" cy=\"220\" r=\"15\"/>\n          <polygon points=\"[200, 235, 200, 255]\"/>\n          <path d=\"M150 250 Q100 250 100 320 Q100 380 200 380 Q300 380 300 320 Q300 250 250 250 Z\"/>\n          <path d=\"M150 150 Q100 150 100 220 Q100 280 200 280 Q300 280 300 220 Q300 150 250 150 Z\"/>\n          <path d=\"M120 150 Q80 100 120 70 Q160 100 150 150 Z\"/>\n          <path d=\"M280 150 Q320 100 280 70 Q240 100 250 150 Z\"/>\n        </g>\n      </svg>"
  },
  {
    "id": "robot",
    "name": "Robot",
    "category": "fantasy",
    "svg": "<svg viewBox=\"0 0 400 400\" xmlns=\"http://www.w3.org/2000/svg\">\n        <g fill=\"none\" stroke=\"#333\" stroke-width=\"3\" stroke-linecap=\"round\" stroke-linejoin=\"round\">\n          <circle cx=\"200\" cy=\"40\" r=\"10\"/>\n          <circle cx=\"170\" cy=\"120\" r=\"15\"/>\n          <circle cx=\"230\" cy=\"120\" r=\"15\"/>\n          <circle cx=\"200\" cy=\"250\" r=\"20\"/>\n          <circle cx=\"160\" cy=\"300\" r=\"10\"/>\n          <circle cx=\"200\" cy=\"300\" r=\"10\"/>\n          <circle cx=\"240\" cy=\"300\" r=\"10\"/>\n          <polygon points=\"[170, 150, 230, 150]\"/>\n          <path d=\"M120 200 L280 200 L280 350 L120 350 Z\"/>\n          <path d=\"M140 80 L260 80 L260 180 L140 180 Z\"/>\n          <path d=\"M200 50 L200 80\"/>\n          <path d=\"M80 220 L120 220 L120 260 L80 260 Z\"/>\n          <path d=\"M280 220 L320 220 L320 260 L280 260 Z\"/>\n        </g>\n      </svg>"
  },
  {
    "id": "dragon",
    "name": "Dragon",
    "category": "fantasy",
    "svg": "<svg viewBox=\"0 0 400 400\" xmlns=\"http://www.w3.org/2000/svg\">\n        <g fill=\"none\" stroke=\"#333\" stroke-width=\"3\" stroke-linecap=\"round\" stroke-linejoin=\"round\">\n          <circle cx=\"210\" cy=\"80\" r=\"5\" fill=\"#333\"/>\n          <circle cx=\"230\" cy=\"80\" r=\"5\" fill=\"#333\"/>\n          <path d=\"M100 250 Q100 150 200 150 Q300 150 300 250 Z\"/>\n          <path d=\"M200 150 Q150 50 200 50 Q250 50 250 100 Q300 100 250 150 Z\"/>\n          <path d=\"M100 250 Q50 200 100 150\"/>\n          <path d=\"M300 250 Q350 200 300 150\"/>\n          <path d=\"M150 150 L120 100 L160 120 Z\"/>\n          <path d=\"M250 150 L280 100 L240 120 Z\"/>\n        </g>\n      </svg>"
  },
  {
    "id": "barn",
    "name": "Farm Barn",
    "category": "scenes",
    "svg": "<svg viewBox=\"0 0 400 400\" xmlns=\"http://www.w3.org/2000/svg\">\n        <g fill=\"none\" stroke=\"#333\" stroke-width=\"3\" stroke-linecap=\"round\" stroke-linejoin=\"round\">\n          <polygon points=\"[150, 250, 250, 350]\"/>\n          <polygon points=\"[250, 250, 150, 350]\"/>\n          <polygon points=\"[100, 220, 150, 220]\"/>\n          <polygon points=\"[250, 220, 300, 220]\"/>\n          <path d=\"M100 200 L300 200 L300 350 L100 350 Z\"/>\n          <path d=\"M100 200 L150 100 L250 100 L300 200 Z\"/>\n          <path d=\"M150 350 L150 250 L250 250 L250 350 Z\"/>\n          <path d=\"M320 150 L380 150 L380 350 L320 350 Z\"/>\n          <path d=\"M320 150 Q350 100 380 150 Z\"/>\n        </g>\n      </svg>"
  },
  {
    "id": "owl",
    "name": "Owl",
    "category": "animals",
    "svg": "<svg viewBox=\"0 0 400 400\" xmlns=\"http://www.w3.org/2000/svg\">\n        <g fill=\"none\" stroke=\"#333\" stroke-width=\"3\" stroke-linecap=\"round\" stroke-linejoin=\"round\">\n          <circle cx=\"160\" cy=\"120\" r=\"30\"/>\n          <circle cx=\"240\" cy=\"120\" r=\"30\"/>\n          <circle cx=\"160\" cy=\"120\" r=\"10\" fill=\"#333\"/>\n          <circle cx=\"240\" cy=\"120\" r=\"10\" fill=\"#333\"/>\n          <ellipse cx=\"2\" cy=\"0\" rx=\"0\" ry=\",\" transform=\"1\"/>\n          <path d=\"M120 150 Q120 50 200 50 Q280 50 280 150 L280 250 Q280 350 200 350 Q120 350 120 250 Z\"/>\n          <path d=\"M120 50 Q100 20 140 50 Z\"/>\n          <path d=\"M280 50 Q300 20 260 50 Z\"/>\n          <path d=\"M120 200 Q80 200 80 250 Q80 300 120 300 Z\"/>\n          <path d=\"M280 200 Q320 200 320 250 Q320 300 280 300 Z\"/>\n        </g>\n      </svg>"
  },
  {
    "id": "puppy",
    "name": "Puppy",
    "category": "animals",
    "svg": "<svg viewBox=\"0 0 400 400\" xmlns=\"http://www.w3.org/2000/svg\">\n        <g fill=\"none\" stroke=\"#333\" stroke-width=\"3\" stroke-linecap=\"round\" stroke-linejoin=\"round\">\n          <circle cx=\"160\" cy=\"170\" r=\"12\" fill=\"#333\"/>\n          <circle cx=\"240\" cy=\"170\" r=\"12\" fill=\"#333\"/>\n          <circle cx=\"200\" cy=\"210\" r=\"15\"/>\n          <polygon points=\"[200, 225, 200, 250]\"/>\n          <path d=\"M120 200 Q120 100 200 100 Q280 100 280 200 Q280 300 200 300 Q120 300 120 200 Z\"/>\n          <path d=\"M120 150 Q50 100 80 250 Q100 280 140 220 Z\"/>\n          <path d=\"M280 150 Q350 100 320 250 Q300 280 260 220 Z\"/>\n        </g>\n      </svg>"
  },
  {
    "id": "turtle",
    "name": "Turtle",
    "category": "animals",
    "svg": "<svg viewBox=\"0 0 400 400\" xmlns=\"http://www.w3.org/2000/svg\">\n        <g fill=\"none\" stroke=\"#333\" stroke-width=\"3\" stroke-linecap=\"round\" stroke-linejoin=\"round\">\n          <circle cx=\"340\" cy=\"215\" r=\"4\" fill=\"#333\"/>\n          <polygon points=\"[150, 150, 150, 250]\"/>\n          <polygon points=\"[200, 150, 200, 250]\"/>\n          <polygon points=\"[250, 150, 250, 250]\"/>\n          <polygon points=\"[100, 200, 300, 200]\"/>\n          <path d=\"M100 250 Q100 150 200 150 Q300 150 300 250 Z\"/>\n          <path d=\"M300 250 Q350 250 350 200 Q380 200 380 230 Q380 280 300 280 Z\"/>\n          <path d=\"M100 250 Q50 250 50 280 Z\"/>\n          <path d=\"M120 250 Q120 300 160 300 Z\"/>\n          <path d=\"M240 250 Q240 300 280 300 Z\"/>\n          <path d=\"M50 250 L350 250\"/>\n        </g>\n      </svg>"
  },
  {
    "id": "alien",
    "name": "Space Alien",
    "category": "fantasy",
    "svg": "<svg viewBox=\"0 0 400 400\" xmlns=\"http://www.w3.org/2000/svg\">\n        <g fill=\"none\" stroke=\"#333\" stroke-width=\"3\" stroke-linecap=\"round\" stroke-linejoin=\"round\">\n          <circle cx=\"100\" cy=\"280\" r=\"10\"/>\n          <circle cx=\"200\" cy=\"280\" r=\"10\"/>\n          <circle cx=\"300\" cy=\"280\" r=\"10\"/>\n          <circle cx=\"180\" cy=\"160\" r=\"8\" fill=\"#333\"/>\n          <circle cx=\"220\" cy=\"160\" r=\"8\" fill=\"#333\"/>\n          <polygon points=\"[200, 120, 200, 80]\"/>\n          <path d=\"M100 250 L300 250 Q350 250 350 280 Q350 310 300 310 L100 310 Q50 310 50 280 Q50 250 100 250 Z\"/>\n          <path d=\"M120 250 Q120 150 200 150 Q280 150 280 250 Z\"/>\n          <path d=\"M160 200 Q160 120 200 120 Q240 120 240 200 Z\"/>\n        </g>\n      </svg>"
  },
  {
    "id": "pizza",
    "name": "Pizza Slice",
    "category": "food",
    "svg": "<svg viewBox=\"0 0 400 400\" xmlns=\"http://www.w3.org/2000/svg\">\n        <g fill=\"none\" stroke=\"#333\" stroke-width=\"3\" stroke-linecap=\"round\" stroke-linejoin=\"round\">\n          <circle cx=\"150\" cy=\"150\" r=\"20\"/>\n          <circle cx=\"220\" cy=\"180\" r=\"25\"/>\n          <circle cx=\"180\" cy=\"250\" r=\"20\"/>\n          <circle cx=\"250\" cy=\"120\" r=\"15\"/>\n          <path d=\"M100 100 L300 100 L200 350 Z\"/>\n          <path d=\"M90 80 Q200 60 310 80 L300 100 L100 100 Z\"/>\n        </g>\n      </svg>"
  },
  {
    "id": "balloon",
    "name": "Hot Air Balloon",
    "category": "vehicles",
    "svg": "<svg viewBox=\"0 0 400 400\" xmlns=\"http://www.w3.org/2000/svg\">\n        <g fill=\"none\" stroke=\"#333\" stroke-width=\"3\" stroke-linecap=\"round\" stroke-linejoin=\"round\">\n          <polygon points=\"[170, 280, 180, 320]\"/>\n          <polygon points=\"[230, 280, 220, 320]\"/>\n          <polygon points=\"[150, 65, 150, 250]\"/>\n          <polygon points=\"[250, 65, 250, 250]\"/>\n          <polygon points=\"[200, 50, 200, 280]\"/>\n          <path d=\"M100 150 Q100 50 200 50 Q300 50 300 150 Q300 250 230 280 L170 280 Q100 250 100 150 Z\"/>\n          <path d=\"M180 320 L220 320 L220 360 L180 360 Z\"/>\n        </g>\n      </svg>"
  },
  {
    "id": "snowman",
    "name": "Snowman",
    "category": "scenes",
    "svg": "<svg viewBox=\"0 0 400 400\" xmlns=\"http://www.w3.org/2000/svg\">\n        <g fill=\"none\" stroke=\"#333\" stroke-width=\"3\" stroke-linecap=\"round\" stroke-linejoin=\"round\">\n          <circle cx=\"200\" cy=\"320\" r=\"70\"/>\n          <circle cx=\"200\" cy=\"200\" r=\"50\"/>\n          <circle cx=\"200\" cy=\"120\" r=\"35\"/>\n          <circle cx=\"185\" cy=\"110\" r=\"5\" fill=\"#333\"/>\n          <circle cx=\"215\" cy=\"110\" r=\"5\" fill=\"#333\"/>\n          <circle cx=\"200\" cy=\"180\" r=\"6\"/>\n          <circle cx=\"200\" cy=\"200\" r=\"6\"/>\n          <circle cx=\"200\" cy=\"220\" r=\"6\"/>\n          <circle cx=\"200\" cy=\"290\" r=\"8\"/>\n          <circle cx=\"200\" cy=\"320\" r=\"8\"/>\n          <circle cx=\"200\" cy=\"350\" r=\"8\"/>\n          <ellipse cx=\"2\" cy=\"0\" rx=\"0\" ry=\",\" transform=\"1\"/>\n          <path d=\"M170 120 L230 120 L220 50 L180 50 Z\"/>\n          <path d=\"M150 120 L250 120\"/>\n          <path d=\"M120 200 Q50 150 80 120\"/>\n          <path d=\"M280 200 Q350 150 320 120\"/>\n        </g>\n      </svg>"
  },
  {
    "id": "tree",
    "name": "Apple Tree",
    "category": "nature",
    "svg": "<svg viewBox=\"0 0 400 400\" xmlns=\"http://www.w3.org/2000/svg\">\n        <g fill=\"none\" stroke=\"#333\" stroke-width=\"3\" stroke-linecap=\"round\" stroke-linejoin=\"round\">\n          <circle cx=\"150\" cy=\"120\" r=\"15\"/>\n          <circle cx=\"250\" cy=\"150\" r=\"15\"/>\n          <circle cx=\"200\" cy=\"100\" r=\"15\"/>\n          <circle cx=\"120\" cy=\"180\" r=\"15\"/>\n          <circle cx=\"280\" cy=\"120\" r=\"15\"/>\n          <path d=\"M180 350 L180 250 Q100 250 80 200 Q50 150 100 100 Q150 50 200 50 Q250 50 300 100 Q350 150 320 200 Q300 250 220 250 L220 350 Z\"/>\n        </g>\n      </svg>"
  },
  {
    "id": "submarine",
    "name": "Submarine",
    "category": "vehicles",
    "svg": "<svg viewBox=\"0 0 400 400\" xmlns=\"http://www.w3.org/2000/svg\">\n        <g fill=\"none\" stroke=\"#333\" stroke-width=\"3\" stroke-linecap=\"round\" stroke-linejoin=\"round\">\n          <circle cx=\"140\" cy=\"230\" r=\"15\"/>\n          <circle cx=\"200\" cy=\"230\" r=\"15\"/>\n          <circle cx=\"260\" cy=\"230\" r=\"15\"/>\n          <path d=\"M100 200 L300 200 Q350 200 350 230 Q350 260 300 260 L100 260 Q50 260 50 230 Q50 200 100 200 Z\"/>\n          <path d=\"M180 200 L180 150 L220 150 L220 200 Z\"/>\n          <path d=\"M200 150 L200 100 L230 100\"/>\n          <path d=\"M350 230 L380 210 L380 250 Z\"/>\n        </g>\n      </svg>"
  },
  {
    "id": "crown",
    "name": "Princess Crown",
    "category": "fantasy",
    "svg": "<svg viewBox=\"0 0 400 400\" xmlns=\"http://www.w3.org/2000/svg\">\n        <g fill=\"none\" stroke=\"#333\" stroke-width=\"3\" stroke-linecap=\"round\" stroke-linejoin=\"round\">\n          <circle cx=\"200\" cy=\"100\" r=\"15\"/>\n          <circle cx=\"50\" cy=\"150\" r=\"15\"/>\n          <circle cx=\"350\" cy=\"150\" r=\"15\"/>\n          <circle cx=\"200\" cy=\"250\" r=\"20\"/>\n          <circle cx=\"140\" cy=\"260\" r=\"15\"/>\n          <circle cx=\"260\" cy=\"260\" r=\"15\"/>\n          <path d=\"M80 300 L320 300 L350 150 L260 220 L200 100 L140 220 L50 150 Z\"/>\n          <path d=\"M80 300 L80 330 L320 330 L320 300 Z\"/>\n        </g>\n      </svg>"
  },
  {
    "id": "firetruck",
    "name": "Fire Truck",
    "category": "vehicles",
    "svg": "<svg viewBox=\"0 0 400 400\" xmlns=\"http://www.w3.org/2000/svg\">\n        <g fill=\"none\" stroke=\"#333\" stroke-width=\"3\" stroke-linecap=\"round\" stroke-linejoin=\"round\">\n          <circle cx=\"120\" cy=\"250\" r=\"30\"/>\n          <circle cx=\"280\" cy=\"250\" r=\"30\"/>\n          <circle cx=\"120\" cy=\"250\" r=\"10\"/>\n          <circle cx=\"280\" cy=\"250\" r=\"10\"/>\n          <path d=\"M50 250 L350 250 L350 150 L250 150 L250 100 L50 100 Z\"/>\n          <path d=\"M260 160 L340 160 L340 200 L260 200 Z\"/>\n          <path d=\"M60 120 L240 120 L240 140 L60 140 Z\"/>\n          <path d=\"M60 160 L240 160 L240 180 L60 180 Z\"/>\n          <path d=\"M300 100 L320 100 L320 150 L300 150 Z\"/>\n        </g>\n      </svg>"
  },
  {
    "id": "sunclouds",
    "name": "Sun and Clouds",
    "category": "nature",
    "svg": "<svg viewBox=\"0 0 400 400\" xmlns=\"http://www.w3.org/2000/svg\">\n        <g fill=\"none\" stroke=\"#333\" stroke-width=\"3\" stroke-linecap=\"round\" stroke-linejoin=\"round\">\n          <circle cx=\"150\" cy=\"100\" r=\"50\"/>\n          <polygon points=\"[150, 30, 150, 10]\"/>\n          <polygon points=\"[150, 170, 150, 190]\"/>\n          <polygon points=\"[80, 100, 60, 100]\"/>\n          <polygon points=\"[220, 100, 240, 100]\"/>\n          <polygon points=\"[100, 50, 85, 35]\"/>\n          <polygon points=\"[200, 150, 215, 165]\"/>\n          <polygon points=\"[100, 150, 85, 165]\"/>\n          <polygon points=\"[200, 50, 215, 35]\"/>\n          <path d=\"M200 200 Q200 150 250 150 Q300 150 300 200 Q350 200 350 250 Q350 300 300 300 L150 300 Q100 300 100 250 Q100 200 150 200 Q150 150 200 200 Z\"/>\n        </g>\n      </svg>"
  },
  {
    "id": "wand",
    "name": "Magic Wand",
    "category": "fantasy",
    "svg": "<svg viewBox=\"0 0 400 400\" xmlns=\"http://www.w3.org/2000/svg\">\n        <g fill=\"none\" stroke=\"#333\" stroke-width=\"3\" stroke-linecap=\"round\" stroke-linejoin=\"round\">\n          <polygon points=\"[100, 80, 120, 100]\"/>\n          <polygon points=\"[80, 100, 100, 120]\"/>\n          <polygon points=\"[280, 80, 300, 100]\"/>\n          <polygon points=\"[300, 80, 280, 100]\"/>\n          <polygon points=\"[100, 200, 120, 220]\"/>\n          <polygon points=\"[120, 200, 100, 220]\"/>\n          <path d=\"M180 150 L150 350 L200 350 L220 150 Z\"/>\n          <path d=\"M200 50 L220 110 L280 120 L230 150 L240 210 L200 180 L160 210 L170 150 L120 120 L180 110 Z\"/>\n        </g>\n      </svg>"
  }
];