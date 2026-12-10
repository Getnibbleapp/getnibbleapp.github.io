// The desktop disc: drag it around, click it to open the panel,
// drop images on it to convert or compress them.
const orb = document.getElementById('orb');
const card = document.getElementById('card');
const $ = (id) => document.getElementById(id);

const SLEEP_AFTER_MS = 3 * 60 * 1000;
let hideTimer, sleepTimer, busy = false;

const ACTIONS = [
  { id: 'jpg', label: 'Convert to JPG', hint: 'Best for sharing and email', tag: 'JPG' },
  { id: 'png', label: 'Convert to PNG', hint: 'Lossless, keeps transparency', tag: 'PNG' },
  { id: 'webp', label: 'Convert to WebP', hint: 'Smallest for websites', tag: 'WEBP' },
  { id: 'shrink', label: 'Reduce file size', hint: 'High quality, smaller file', tag: 'SMALLER' },
];

function setState(state) {
  orb.className = `orb ${state}`;
}

function wake() {
  if (orb.classList.contains('sleepy')) setState('idle');
  clearTimeout(sleepTimer);
  sleepTimer = setTimeout(() => { if (!busy) setState('sleepy'); }, SLEEP_AFTER_MS);
}

function formatSize(bytes) {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

// Show the card. actions: [{ label, hint, tag, onClick, kind }]; ms = auto-hide delay (0 = stay).
function show({ eyebrow = 'Nibble', title = '', body = '', actions = [], foot = false, ms = 4500 }) {
  clearTimeout(hideTimer);
  $('card-eyebrow').textContent = eyebrow;
  $('card-title').textContent = title;
  $('card-body').textContent = body;
  $('card-foot').hidden = !foot;
  $('actions').replaceChildren(...actions.map((a) => {
    const btn = document.createElement('button');
    btn.className = `action${a.kind ? ` ${a.kind}` : ''}`;
    const text = document.createElement('span');
    const label = document.createElement('span');
    label.className = 'label';
    label.textContent = a.label;
    text.append(label);
    if (a.hint) {
      const hint = document.createElement('span');
      hint.className = 'hint';
      hint.textContent = a.hint;
      text.append(hint);
    }
    btn.append(text);
    if (a.tag) {
      const tag = document.createElement('span');
      tag.className = `tag${a.tagKind ? ` ${a.tagKind}` : ''}`;
      tag.textContent = a.tag;
      btn.append(tag);
    }
    btn.addEventListener('click', (e) => { e.stopPropagation(); a.onClick(); });
    return btn;
  }));
  card.hidden = false;
  fit();
  if (!actions.length && ms) hideTimer = setTimeout(hide, ms);
}

function hide() { card.hidden = true; fit(); }

// Ask the main process to size the window to exactly the disc plus the card.
const ORB_BLOCK = 120 + 6 + 10;
function fit() {
  const cardH = card.hidden ? 0 : Math.ceil(card.getBoundingClientRect().height) + 4;
  window.nibble.size(ORB_BLOCK + cardH);
}
new ResizeObserver(fit).observe(card);
$('card-close').addEventListener('click', () => { hide(); if (!busy) setState('idle'); });

// Short notices from the main process (reminders, "Copied").
window.nibble.onSay((text) => { wake(); show({ title: text }); });

// ---------- Drag to move, click to open ----------
let drag = null;
orb.addEventListener('pointerdown', (e) => {
  drag = { x: e.screenX, y: e.screenY, moved: 0 };
  orb.setPointerCapture(e.pointerId);
});
orb.addEventListener('pointermove', (e) => {
  if (!drag) return;
  const dx = e.screenX - drag.x, dy = e.screenY - drag.y;
  if (!dx && !dy) return;
  drag.moved += Math.abs(dx) + Math.abs(dy);
  drag.x = e.screenX; drag.y = e.screenY;
  window.nibble.move(dx, dy);
});
orb.addEventListener('pointerup', () => {
  if (drag && drag.moved < 5) { wake(); window.nibble.click(); }
  drag = null;
});
orb.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); window.nibble.click(); }
});

// ---------- Drop images to process them ----------
let dragDepth = 0;
document.addEventListener('dragenter', (e) => {
  e.preventDefault();
  if (busy) return;
  dragDepth++;
  wake();
  setState('hungry');
  show({ title: 'Release to add', body: 'Images and PDFs are processed on this device.', ms: 0 });
});
document.addEventListener('dragover', (e) => e.preventDefault());
document.addEventListener('dragleave', () => {
  dragDepth = Math.max(0, dragDepth - 1);
  if (!dragDepth && !busy) { setState('idle'); hide(); }
});
document.addEventListener('drop', async (e) => {
  e.preventDefault();
  dragDepth = 0;
  if (busy) return;
  const paths = [...e.dataTransfer.files].map((f) => window.nibble.pathFor(f)).filter(Boolean);
  offer(await window.nibble.drop(paths));
});

const PDF_ACTIONS = {
  topdf: { id: 'topdf', label: 'Make a PDF', hint: 'One page per image', tag: 'PDF' },
  merge: { id: 'merge', label: 'Combine into one PDF', hint: 'In the order you dropped them', tag: 'PDF' },
  split: { id: 'split', label: 'Split into pages', hint: 'One PDF per page, in a new folder', tag: 'PDF' },
  nobg: { id: 'nobg', label: 'Remove background', hint: 'Cut out the subject', tag: 'PNG' },
  ocr: { id: 'ocr', label: 'Copy text', hint: 'Read the words in the image', tag: 'TEXT' },
};

function plural(n, word) { return `${n} ${word}${n === 1 ? '' : 's'}`; }

function upsell() {
  setState('idle');
  show({
    eyebrow: 'Nibble Pro',
    title: 'This is a Pro feature',
    body: 'Background removal, PDF tools, text from screenshots and whole batches at once. One payment, no subscription.',
    ms: 0,
    actions: [
      { label: 'See Nibble Pro', kind: 'primary', onClick: () => { hide(); window.nibble.openPanel('pro'); } },
      { label: 'Not now', kind: 'subtle', onClick: hide },
    ],
  });
}

// Build the action list for what was dropped. Pro-only actions carry a PRO tag
// for free users and open the upgrade card instead of running.
function offer(info) {
  const proAction = (a, files) => ({
    ...a,
    tag: info.isPro ? a.tag : 'PRO',
    tagKind: info.isPro ? '' : 'pro',
    onClick: () => (info.isPro ? run(a.id, files) : upsell()),
  });

  if (info.pdfs.length) {
    setState('hungry');
    const actions = info.pdfs.length > 1
      ? [proAction(PDF_ACTIONS.merge, info.pdfs)]
      : [proAction(PDF_ACTIONS.split, info.pdfs)];
    const extra = info.images.length ? ' Drop images on their own to convert them.' : '';
    return show({
      eyebrow: 'Choose an action', title: `${plural(info.pdfs.length, 'PDF')} ready`,
      body: extra.trim(), foot: true, ms: 0, actions,
    });
  }

  if (!info.images.length) {
    setState('idle');
    return show({
      title: info.skipped ? 'This file type is not supported yet' : 'Nothing to process',
      body: info.skipped ? 'Nibble works with images and PDFs.' : '',
    });
  }

  setState('hungry');
  const n = info.images.length;
  const limited = !info.isPro && n > 1;
  const one = limited ? info.images.slice(0, 1) : info.images;
  show({
    eyebrow: 'Choose an action',
    title: n === 1 ? 'One image ready' : `${n} images ready`,
    body: limited ? `The free version converts one image at a time. Pro processes all ${n}.` : '',
    foot: true,
    ms: 0,
    actions: [
      ...ACTIONS.map((a) => ({ ...a, onClick: () => run(a.id, one) })),
      proAction(PDF_ACTIONS.nobg, info.images.slice(0, 1)),
      proAction(PDF_ACTIONS.ocr, info.images.slice(0, 1)),
      proAction(PDF_ACTIONS.topdf, info.images),
    ],
  });
}

function resultText(action, ok) {
  const r = ok[0];
  if (action === 'nobg') return { title: 'Background removed', body: 'Saved as a transparent PNG next to the original.' };
  if (action === 'ocr') {
    if (!r.text) return { title: 'No text found', body: 'Try a sharper or larger image.' };
    const preview = r.text.length > 140 ? `${r.text.slice(0, 140)}…` : r.text;
    return { title: `Copied ${r.text.split(/\s+/).length} words`, body: preview, copied: true };
  }
  if (action === 'topdf') return { title: `PDF created · ${plural(r.count, 'page')}`, body: 'Saved beside your images.' };
  if (action === 'merge') return { title: `Combined ${plural(r.count, 'PDF')}`, body: 'Saved as Combined.pdf beside the originals.' };
  if (action === 'split') return { title: `Split into ${plural(r.count, 'page')}`, body: 'Saved in a new folder beside the original.' };
  if (action === 'shrink') {
    const before = ok.reduce((s, x) => s + x.before, 0);
    const after = ok.reduce((s, x) => s + x.after, 0);
    if (after < before) {
      return { title: `${formatSize(before)} → ${formatSize(after)}`, body: `${Math.round((1 - after / before) * 100)}% smaller. Saved beside the original.` };
    }
    return { title: 'Already well optimised', body: 'We kept your original; a smaller version would lose quality.' };
  }
  return { title: ok.length === 1 ? 'Saved beside the original' : `${ok.length} images saved`, body: 'Your original file is untouched.' };
}

async function run(action, files) {
  busy = true;
  setState('eating');
  show({ eyebrow: 'Working', title: 'Processing on this device…', foot: true, ms: 0 });
  const started = Date.now();
  const results = await window.nibble.act(action, files);
  await new Promise((r) => setTimeout(r, Math.max(0, 900 - (Date.now() - started))));
  busy = false;
  if (results[0]?.pro) return upsell();
  const ok = results.filter((r) => r.ok);
  if (!ok.length) {
    setState('idle');
    return show({ eyebrow: 'Could not process', title: 'That didn’t work', body: results[0]?.error || 'This file could not be read.', ms: 8000 });
  }
  setState('happy');
  setTimeout(() => setState('idle'), 1600);
  const text = resultText(action, ok);
  show({
    eyebrow: text.copied ? 'Copied to clipboard' : 'Done',
    title: text.title,
    body: text.body,
    ms: 0,
    actions: action === 'ocr'
      ? [{ label: 'Done', kind: 'primary', onClick: hide }]
      : [
        { label: 'Show in folder', kind: 'primary', onClick: () => { window.nibble.showInFolder(ok[0].out); hide(); } },
        { label: 'Dismiss', kind: 'subtle', onClick: hide },
      ],
  });
}

wake();
setTimeout(() => show({ eyebrow: 'Welcome', title: 'Drop images or PDFs here', body: 'Convert, compress and combine them privately, right on this computer.' }), 600);
