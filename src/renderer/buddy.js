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
  { id: 'shrink', label: 'Reduce file size', hint: 'High quality, up to 2560 px', tag: 'SMALLER' },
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
      tag.className = 'tag';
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
  show({ title: 'Release to add', body: 'Images are processed on this device.', ms: 0 });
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

function offer(info) {
  if (!info.files.length) {
    setState('idle');
    return show({
      title: info.skipped ? 'Images only, for now' : 'Nothing to process',
      body: info.skipped ? 'PDF tools arrive with Nibble Pro.' : '',
    });
  }
  setState('hungry');
  const title = info.files.length === 1 ? 'One image ready' : `${info.files.length} images ready`;
  const body = info.limited ? `The free version handles one image at a time. Pro processes all ${info.total}.` : '';
  show({
    eyebrow: 'Choose an action',
    title,
    body,
    foot: true,
    ms: 0,
    actions: ACTIONS.map((a) => ({ ...a, onClick: () => run(a.id, info.files) })),
  });
}

async function run(action, files) {
  busy = true;
  setState('eating');
  show({ eyebrow: 'Working', title: 'Processing on this device…', foot: true, ms: 0 });
  const started = Date.now();
  const results = await window.nibble.act(action, files);
  await new Promise((r) => setTimeout(r, Math.max(0, 900 - (Date.now() - started))));
  busy = false;
  const ok = results.filter((r) => r.ok);
  if (!ok.length) {
    setState('idle');
    return show({ eyebrow: 'Could not process', title: 'This file could not be read', body: results[0]?.error || '', ms: 8000 });
  }
  setState('happy');
  setTimeout(() => setState('idle'), 1600);
  let title = ok.length === 1 ? 'Saved beside the original' : `${ok.length} images saved`;
  let body = 'Your original file is untouched.';
  if (action === 'shrink') {
    const before = ok.reduce((s, r) => s + r.before, 0);
    const after = ok.reduce((s, r) => s + r.after, 0);
    if (after < before) {
      title = `${formatSize(before)} → ${formatSize(after)}`;
      body = `${Math.round((1 - after / before) * 100)}% smaller. Saved beside the original.`;
    } else {
      title = 'Already well optimised';
      body = 'We kept your original; a smaller version would lose quality.';
    }
  }
  show({
    eyebrow: 'Done',
    title,
    body,
    ms: 0,
    actions: [
      { label: 'Show in folder', kind: 'primary', onClick: () => { window.nibble.showInFolder(ok[0].out); hide(); } },
      { label: 'Dismiss', kind: 'subtle', onClick: hide },
    ],
  });
}

wake();
setTimeout(() => show({ eyebrow: 'Welcome', title: 'Drop images here', body: 'Convert or compress them privately, right on this computer.' }), 600);
