// Renders assets/icon.svg into the asset catalogue: 1024 px, square, no alpha
// channel, which is what the App Store asks for.
// Run after `npm ci` in tests/ci, which supplies the browser: node render-icon.mjs
import { createRequire } from 'node:module';
import { readFileSync, writeFileSync } from 'node:fs';
import { crc32, deflateSync } from 'node:zlib';
import assert from 'node:assert/strict';

const here = import.meta.dirname;
const { chromium } = createRequire(here + '/../tests/ci/package.json')('playwright');
const SIZE = 1024;
const svg = readFileSync(here + '/assets/icon.svg', 'utf8');
assert.doesNotMatch(svg, /<text|<image|href=/, 'The icon is drawn, with no text and no pictures');

const browser = await chromium.launch();
let rgba;
try {
  const page = await browser.newPage();
  const base64 = await page.evaluate(async ({ svg, SIZE }) => {
    const image = new Image();
    image.src = 'data:image/svg+xml,' + encodeURIComponent(svg);
    await image.decode();
    const canvas = Object.assign(document.createElement('canvas'), { width: SIZE, height: SIZE });
    const context = canvas.getContext('2d');
    context.drawImage(image, 0, 0, SIZE, SIZE);
    const { data } = context.getImageData(0, 0, SIZE, SIZE);
    return new Promise(resolve => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result.split(',')[1]);
      reader.readAsDataURL(new Blob([data]));
    });
  }, { svg, SIZE });
  rgba = Buffer.from(base64, 'base64');
} finally {
  await browser.close();
}

// Browsers only write PNGs with alpha, so the file is put together here
const rows = Buffer.alloc(SIZE * (1 + SIZE * 3));
for (let y = 0; y < SIZE; y++) {
  for (let x = 0; x < SIZE; x++) {
    const from = (y * SIZE + x) * 4;
    assert.equal(rgba[from + 3], 255, `The icon is see-through at ${x},${y}`);
    rgba.copy(rows, y * (1 + SIZE * 3) + 1 + x * 3, from, from + 3);
  }
}
const chunk = (type, data) => {
  const body = Buffer.concat([Buffer.from(type), data]);
  const length = Buffer.alloc(4);
  const sum = Buffer.alloc(4);
  length.writeUInt32BE(data.length);
  sum.writeUInt32BE(crc32(body));
  return Buffer.concat([length, body, sum]);
};
const header = Buffer.alloc(13);
header.writeUInt32BE(SIZE, 0);
header.writeUInt32BE(SIZE, 4);
header.set([8, 2, 0, 0, 0], 8);   // 8 bits, RGB
const output = here + '/ios/App/App/Assets.xcassets/AppIcon.appiconset/AppIcon-512@2x.png';
writeFileSync(output, Buffer.concat([
  Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
  chunk('IHDR', header),
  chunk('sRGB', Buffer.from([0])),
  chunk('IDAT', deflateSync(rows, { level: 9 })),
  chunk('IEND', Buffer.alloc(0)),
]));
console.log('Wrote', output);
