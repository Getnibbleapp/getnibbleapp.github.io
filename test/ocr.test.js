const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const sharp = require('sharp');
const ocr = require('../src/lib/ocr');

const tmp = path.join(__dirname, 'tmp', 'ocr');

test.after(() => ocr.shutdown());

test('reads text from a screenshot, offline', async () => {
  fs.mkdirSync(tmp, { recursive: true });
  const file = path.join(tmp, 'shot.png');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="900" height="220">
    <rect width="100%" height="100%" fill="#ffffff"/>
    <text x="30" y="80" font-family="DejaVu Sans, Arial, sans-serif" font-size="34" fill="#111">Order number 48213 ships Friday</text>
    <text x="30" y="150" font-family="DejaVu Sans, Arial, sans-serif" font-size="34" fill="#111">Total due: $129.40</text>
  </svg>`;
  await sharp(Buffer.from(svg)).png().toFile(file);
  const text = await ocr.readText(file);
  assert.match(text, /Order number 48213 ships Friday/);
  assert.match(text, /\$129\.40/);
});
