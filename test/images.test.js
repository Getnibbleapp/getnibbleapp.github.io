const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const sharp = require('sharp');
const images = require('../src/lib/images');

const tmp = path.join(__dirname, 'tmp', 'img');

test.before(async () => {
  fs.rmSync(tmp, { recursive: true, force: true });
  fs.mkdirSync(tmp, { recursive: true });
  // A noisy 3000x2000 photo-like PNG so shrinking has real work to do.
  const raw = Buffer.alloc(3000 * 2000 * 3);
  for (let i = 0; i < raw.length; i++) raw[i] = (i * 7919) % 251;
  await sharp(raw, { raw: { width: 3000, height: 2000, channels: 3 } }).png().toFile(path.join(tmp, 'photo.png'));
});

test('recognises image files', () => {
  assert.ok(images.isImage('a/B.HEIC'));
  assert.ok(images.isImage('x.jpeg'));
  assert.ok(!images.isImage('notes.pdf'));
});

for (const fmt of ['jpg', 'png', 'webp']) {
  test(`converts PNG to ${fmt}`, async () => {
    const out = await images.convert(path.join(tmp, 'photo.png'), fmt);
    const meta = await sharp(out).metadata();
    assert.strictEqual(meta.format, fmt === 'jpg' ? 'jpeg' : fmt);
    assert.strictEqual(meta.width, 3000);
  });
}

test('never overwrites: second convert gets a new name', async () => {
  const out = await images.convert(path.join(tmp, 'photo.png'), 'png');
  assert.match(path.basename(out), /photo \(\d\)\.png/);
});

test('shrink makes a smaller, capped file', async () => {
  const src = path.join(tmp, 'photo.jpg');
  const r = await images.shrink(src);
  const meta = await sharp(r.out).metadata();
  assert.ok(meta.width <= 2560);
  assert.ok(r.after < r.before, `${r.after} should be < ${r.before}`);
});

test('bad file gives a clear error', async () => {
  const bad = path.join(tmp, 'broken.jpg');
  fs.writeFileSync(bad, 'not an image');
  await assert.rejects(images.convert(bad, 'png'));
});

test('shrink never returns a bigger file', async () => {
  // A flat-colour PNG is already tiny; shrinking must keep the original.
  const flat = path.join(tmp, 'flat.png');
  await sharp({ create: { width: 400, height: 400, channels: 3, background: '#3366aa' } }).png().toFile(flat);
  const r = await images.shrink(flat);
  assert.ok(r.after <= r.before);
  assert.ok(fs.existsSync(r.out));
});
