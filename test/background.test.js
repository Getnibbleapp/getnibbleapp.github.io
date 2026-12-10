const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const sharp = require('sharp');
const { removeBackground, shutdown } = require('../src/lib/background');

const tmp = path.join(__dirname, 'tmp', 'bg');

test('removes a plain background around a subject', async () => {
  fs.rmSync(tmp, { recursive: true, force: true });
  fs.mkdirSync(tmp, { recursive: true });
  // A dark round object on a light, slightly textured backdrop.
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="400">
    <defs><radialGradient id="g"><stop offset="0" stop-color="#3a5a8c"/><stop offset="1" stop-color="#14243d"/></radialGradient></defs>
    <rect width="100%" height="100%" fill="#ece6dc"/>
    <circle cx="300" cy="200" r="120" fill="url(#g)"/></svg>`;
  const src = path.join(tmp, 'object.jpg');
  await sharp(Buffer.from(svg)).jpeg().toFile(src);
  const r = await removeBackground(src);
  assert.match(path.basename(r.out), /object - no background\.png$/);
  const { data, info } = await sharp(r.out).raw().toBuffer({ resolveWithObject: true });
  assert.equal(info.channels, 4);
  const alphaAt = (x, y) => data[(y * info.width + x) * 4 + 3];
  assert.ok(alphaAt(300, 200) > 200, 'centre of the object stays');
  assert.ok(alphaAt(20, 20) < 40, 'corner background is removed');
  await shutdown();
});
