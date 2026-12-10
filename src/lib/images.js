// Offline image tools: convert between formats and shrink file size.
// Everything runs on the user's computer; nothing is uploaded.
const fs = require('fs/promises');
const path = require('path');
const sharp = require('sharp');
const heicConvert = require('heic-convert');

const IMAGE_EXTS = ['.jpg', '.jpeg', '.png', '.webp', '.heic', '.heif', '.gif', '.tif', '.tiff', '.avif', '.bmp'];
const OUTPUT_FORMATS = { jpg: '.jpg', png: '.png', webp: '.webp' };

function isImage(file) {
  return IMAGE_EXTS.includes(path.extname(file).toLowerCase());
}

function isHeic(file) {
  return ['.heic', '.heif'].includes(path.extname(file).toLowerCase());
}

// sharp's bundled build cannot decode iPhone HEIC photos, so decode those first.
async function loadInput(file) {
  const buf = await fs.readFile(file);
  if (!isHeic(file)) return buf;
  return Buffer.from(await heicConvert({ buffer: buf, format: 'PNG' }));
}

// Pick a file name next to the original that does not overwrite anything.
async function freeName(dir, base, ext) {
  let candidate = path.join(dir, `${base}${ext}`);
  for (let i = 2; ; i++) {
    try {
      await fs.access(candidate);
      candidate = path.join(dir, `${base} (${i})${ext}`);
    } catch {
      return candidate;
    }
  }
}

function encode(pipeline, format, quality) {
  if (format === 'jpg') return pipeline.flatten({ background: '#ffffff' }).jpeg({ quality, mozjpeg: true });
  if (format === 'png') return pipeline.png({ compressionLevel: 9, palette: quality < 90 });
  if (format === 'webp') return pipeline.webp({ quality });
  throw new Error(`Unknown format: ${format}`);
}

async function convert(file, format) {
  if (!OUTPUT_FORMATS[format]) throw new Error(`Unknown format: ${format}`);
  const input = await loadInput(file);
  const { dir, name } = path.parse(file);
  const out = await freeName(dir, name, OUTPUT_FORMATS[format]);
  await encode(sharp(input, { animated: false }).rotate(), format, 90).toFile(out);
  return out;
}

// Shrink: cap the long edge at 2560px and re-encode at a lower quality.
// HEIC, TIFF and BMP become JPG because most websites cannot read them.
async function shrink(file) {
  const ext = path.extname(file).toLowerCase();
  const format = ext === '.png' ? 'png' : ext === '.webp' ? 'webp' : 'jpg';
  const input = await loadInput(file);
  const { dir, name } = path.parse(file);
  const out = await freeName(dir, `${name}-small`, OUTPUT_FORMATS[format]);
  const pipeline = sharp(input, { animated: false })
    .rotate()
    .resize({ width: 2560, height: 2560, fit: 'inside', withoutEnlargement: true });
  await encode(pipeline, format, 72).toFile(out);
  const [before, after] = await Promise.all([fs.stat(file), fs.stat(out)]);
  // Never hand back a bigger file: if we could not beat the original
  // (and it is a format websites accept), keep the original.
  if (after.size >= before.size && !['.heic', '.heif', '.tif', '.tiff', '.bmp'].includes(ext)) {
    await fs.unlink(out);
    return { out: file, before: before.size, after: before.size, unchanged: true };
  }
  return { out, before: before.size, after: after.size };
}

module.exports = { isImage, isHeic, convert, shrink, loadInput, freeName, IMAGE_EXTS };
