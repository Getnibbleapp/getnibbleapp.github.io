// Offline background removal. Runs a small segmentation model (ONNX) on the
// CPU, turns its mask into an alpha channel and saves a transparent PNG.
const path = require('path');
const fs = require('fs');
const sharp = require('sharp');
const { loadInput, freeName } = require('./images');

const MODELS = {
  // Settings follow rembg's sessions for these models.
  isnet: { file: 'isnet-general-use.onnx', size: 1024, mean: [0.5, 0.5, 0.5], std: [1, 1, 1] },
  silueta: { file: 'silueta.onnx', size: 320, mean: [0.485, 0.456, 0.406], std: [0.229, 0.224, 0.225] },
  u2netp: { file: 'u2netp.onnx', size: 320, mean: [0.485, 0.456, 0.406], std: [0.229, 0.224, 0.225] },
};
let MODEL_DIR = process.env.NIBBLE_MODEL_DIR
  || path.join(__dirname, '..', '..', 'models');
MODEL_DIR = MODEL_DIR.replace(`app.asar${path.sep}`, `app.asar.unpacked${path.sep}`);
const DEFAULT_MODEL = process.env.NIBBLE_BG_MODEL || 'silueta';

const sessions = {};
function loadRuntime() {
  try {
    return require('onnxruntime-node');
  } catch {
    throw new Error('Background removal is not available on this computer yet.');
  }
}

async function getSession(name) {
  if (!sessions[name]) {
    const ort = loadRuntime();
    sessions[name] = ort.InferenceSession.create(path.join(MODEL_DIR, MODELS[name].file), {
      executionProviders: ['cpu'],
      graphOptimizationLevel: 'all',
    });
  }
  return sessions[name];
}

async function removeBackground(file, { model = DEFAULT_MODEL } = {}) {
  const ort = loadRuntime();
  const cfg = MODELS[model];
  const input = sharp(await loadInput(file)).rotate();
  const { data: rgb, info } = await input.clone().removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const { width, height } = info;

  const s = cfg.size;
  const small = await sharp(rgb, { raw: { width, height, channels: 3 } })
    .resize(s, s, { fit: 'fill', kernel: 'lanczos3' }).raw().toBuffer();
  // rembg divides by the image's max pixel value before normalising.
  let max = 1;
  for (let i = 0; i < small.length; i++) if (small[i] > max) max = small[i];
  const tensor = new Float32Array(3 * s * s);
  for (let i = 0; i < s * s; i++) {
    for (let c = 0; c < 3; c++) {
      tensor[c * s * s + i] = (small[i * 3 + c] / max - cfg.mean[c]) / cfg.std[c];
    }
  }
  const session = await getSession(model);
  const feeds = { [session.inputNames[0]]: new ort.Tensor('float32', tensor, [1, 3, s, s]) };
  const out = (await session.run(feeds))[session.outputNames[0]].data;

  let lo = Infinity; let hi = -Infinity;
  for (let i = 0; i < s * s; i++) { if (out[i] < lo) lo = out[i]; if (out[i] > hi) hi = out[i]; }
  const mask = Buffer.alloc(s * s);
  for (let i = 0; i < s * s; i++) mask[i] = Math.round(((out[i] - lo) / (hi - lo || 1)) * 255);
  const alpha = await sharp(mask, { raw: { width: s, height: s, channels: 1 } })
    .resize(width, height, { fit: 'fill', kernel: 'lanczos3' }).extractChannel(0).raw().toBuffer();

  const rgba = Buffer.alloc(width * height * 4);
  let kept = 0;
  for (let i = 0; i < width * height; i++) {
    rgba[i * 4] = rgb[i * 3]; rgba[i * 4 + 1] = rgb[i * 3 + 1]; rgba[i * 4 + 2] = rgb[i * 3 + 2];
    rgba[i * 4 + 3] = alpha[i];
    if (alpha[i] > 127) kept++;
  }
  if (kept < width * height * 0.005) throw new Error('Could not find a clear subject in this image.');

  const base = path.basename(file, path.extname(file));
  const outFile = await freeName(path.dirname(file), `${base} - no background`, '.png');
  await sharp(rgba, { raw: { width, height, channels: 4 } }).png({ compressionLevel: 9 }).toFile(outFile);
  return { out: outFile, before: fs.statSync(file).size, after: fs.statSync(outFile).size };
}

async function shutdown() {
  for (const k of Object.keys(sessions)) {
    try { await (await sessions[k]).release(); } catch { /* already closed */ }
    delete sessions[k];
  }
}

module.exports = { removeBackground, shutdown, MODELS, MODEL_DIR };
