// Offline PDF tools: combine PDFs, turn images into a PDF, split a PDF into pages.
const fs = require('fs/promises');
const path = require('path');
const sharp = require('sharp');
const { PDFDocument } = require('pdf-lib');
const { loadInput, freeName } = require('./images');

const A4 = { width: 595.28, height: 841.89 }; // points
const MARGIN = 28;

function isPdf(file) {
  return path.extname(file).toLowerCase() === '.pdf';
}

async function readPdf(file) {
  try {
    return await PDFDocument.load(await fs.readFile(file));
  } catch (err) {
    if (/encrypt/i.test(err.message)) throw new Error(`${path.basename(file)} is password-protected.`);
    throw new Error(`${path.basename(file)} is not a readable PDF.`);
  }
}

async function save(doc, dir, base) {
  const out = await freeName(dir, base, '.pdf');
  await fs.writeFile(out, await doc.save());
  return out;
}

// Combine several PDFs, in the order given, into one.
async function merge(files) {
  const out = await PDFDocument.create();
  for (const file of files) {
    const src = await readPdf(file);
    const pages = await out.copyPages(src, src.getPageIndices());
    pages.forEach((p) => out.addPage(p));
  }
  return save(out, path.dirname(files[0]), 'Combined');
}

// One image per A4 page, centred, keeping its shape. Photos are stored as
// JPEG (capped at print resolution) so the PDF stays a sensible size.
async function imagesToPdf(files) {
  const doc = await PDFDocument.create();
  for (const file of files) {
    const input = await loadInput(file);
    const img = sharp(input).rotate().resize({ width: 2480, height: 2480, fit: 'inside', withoutEnlargement: true });
    const meta = await sharp(input).metadata();
    const keepPng = meta.hasAlpha && path.extname(file).toLowerCase() === '.png';
    const bytes = keepPng ? await img.png().toBuffer() : await img.flatten({ background: '#ffffff' }).jpeg({ quality: 85 }).toBuffer();
    const embedded = keepPng ? await doc.embedPng(bytes) : await doc.embedJpg(bytes);
    const landscape = embedded.width > embedded.height;
    const pw = landscape ? A4.height : A4.width;
    const ph = landscape ? A4.width : A4.height;
    const scale = Math.min((pw - 2 * MARGIN) / embedded.width, (ph - 2 * MARGIN) / embedded.height);
    const w = embedded.width * scale, h = embedded.height * scale;
    doc.addPage([pw, ph]).drawImage(embedded, { x: (pw - w) / 2, y: (ph - h) / 2, width: w, height: h });
  }
  const base = files.length === 1 ? path.parse(files[0]).name : 'Images';
  return save(doc, path.dirname(files[0]), base);
}

// Save each page as its own PDF in a new folder beside the original.
async function split(file) {
  const src = await readPdf(file);
  const { dir, name } = path.parse(file);
  let folder = path.join(dir, `${name} pages`);
  for (let i = 2; ; i++) {
    try { await fs.access(folder); folder = path.join(dir, `${name} pages (${i})`); } catch { break; }
  }
  await fs.mkdir(folder);
  const count = src.getPageCount();
  const width = String(count).length;
  const outs = [];
  for (let i = 0; i < count; i++) {
    const one = await PDFDocument.create();
    const [page] = await one.copyPages(src, [i]);
    one.addPage(page);
    const out = path.join(folder, `${name} - page ${String(i + 1).padStart(width, '0')}.pdf`);
    await fs.writeFile(out, await one.save());
    outs.push(out);
  }
  return { folder, pages: outs };
}

module.exports = { isPdf, merge, imagesToPdf, split };
