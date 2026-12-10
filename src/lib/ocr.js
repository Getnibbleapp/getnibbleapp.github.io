// Offline text recognition for screenshots and photos of documents.
// The English model ships inside the app, so nothing is downloaded or uploaded.
const path = require('path');
const sharp = require('sharp');
const { createWorker } = require('tesseract.js');
const { loadInput } = require('./images');

const LANG_PATH = path.join(path.dirname(require.resolve('@tesseract.js-data/eng')), '4.0.0_best_int')
  // Packaged builds keep the model outside the app archive so it can be read as a file.
  .replace(`app.asar${path.sep}`, `app.asar.unpacked${path.sep}`);

let workerPromise = null;
function getWorker() {
  if (!workerPromise) {
    workerPromise = createWorker('eng', 1, { langPath: LANG_PATH, gzip: true, cacheMethod: 'none' })
      .catch((err) => { workerPromise = null; throw err; });
  }
  return workerPromise;
}

// Upscale small screenshots and go greyscale: both help recognition noticeably.
async function prepare(file) {
  const input = await loadInput(file);
  const meta = await sharp(input).metadata();
  const scale = meta.width && meta.width < 1400 ? 2 : 1;
  return sharp(input).rotate()
    .resize({ width: Math.round((meta.width || 1000) * scale), withoutEnlargement: false })
    .greyscale().normalise().png().toBuffer();
}

async function readText(file) {
  const worker = await getWorker();
  const { data } = await worker.recognize(await prepare(file));
  return data.text.replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
}

async function shutdown() {
  if (!workerPromise) return;
  const w = await workerPromise.catch(() => null);
  workerPromise = null;
  if (w) await w.terminate();
}

module.exports = { readText, shutdown, LANG_PATH };
