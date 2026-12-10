const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const sharp = require('sharp');
const { PDFDocument } = require('pdf-lib');
const pdfs = require('../src/lib/pdfs');

const tmp = path.join(__dirname, 'tmp', 'pdf');

async function makePdf(name, pages) {
  const doc = await PDFDocument.create();
  for (let i = 0; i < pages; i++) doc.addPage([300, 400]);
  const file = path.join(tmp, name);
  fs.writeFileSync(file, await doc.save());
  return file;
}
const pageCount = async (f) => (await PDFDocument.load(fs.readFileSync(f))).getPageCount();

test.before(() => { fs.rmSync(tmp, { recursive: true, force: true }); fs.mkdirSync(tmp, { recursive: true }); });

test('merges PDFs in order', async () => {
  const a = await makePdf('a.pdf', 2), b = await makePdf('b.pdf', 3);
  const out = await pdfs.merge([a, b]);
  assert.strictEqual(path.basename(out), 'Combined.pdf');
  assert.strictEqual(await pageCount(out), 5);
});

test('splits a PDF into one file per page', async () => {
  const f = await makePdf('report.pdf', 12);
  const r = await pdfs.split(f);
  assert.strictEqual(r.pages.length, 12);
  assert.match(path.basename(r.pages[0]), /report - page 01\.pdf/);
  assert.strictEqual(await pageCount(r.pages[11]), 1);
});

test('turns images into a PDF, one page each, landscape when wide', async () => {
  const wide = path.join(tmp, 'wide.jpg'), tall = path.join(tmp, 'tall.png');
  await sharp({ create: { width: 1600, height: 900, channels: 3, background: '#884422' } }).jpeg().toFile(wide);
  await sharp({ create: { width: 600, height: 1000, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0.5 } } }).png().toFile(tall);
  const out = await pdfs.imagesToPdf([wide, tall]);
  const doc = await PDFDocument.load(fs.readFileSync(out));
  assert.strictEqual(doc.getPageCount(), 2);
  const [p1, p2] = doc.getPages();
  assert.ok(p1.getWidth() > p1.getHeight());
  assert.ok(p2.getHeight() > p2.getWidth());
});

test('a broken PDF gives a clear error', async () => {
  const bad = path.join(tmp, 'bad.pdf');
  fs.writeFileSync(bad, 'nope');
  await assert.rejects(pdfs.split(bad), /not a readable PDF/);
});
