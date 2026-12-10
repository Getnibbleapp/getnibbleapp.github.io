// The desktop buddy: drag it around, click it to open the panel,
// drop files on it to fix them.
const buddyEl = document.getElementById('buddy');
const bubble = document.getElementById('bubble');
const bubbleText = document.getElementById('bubble-text');
const chips = document.getElementById('chips');

const SLEEP_AFTER_MS = 3 * 60 * 1000;
let hideTimer, sleepTimer, busy = false;

function setState(state) {
  buddyEl.className = `buddy ${state}`;
}

function wake() {
  if (buddyEl.classList.contains('sleepy')) setState('idle');
  clearTimeout(sleepTimer);
  sleepTimer = setTimeout(() => { if (!busy) setState('sleepy'); }, SLEEP_AFTER_MS);
}

function formatSize(bytes) {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

// Show a message. `buttons` is a list of { label, onClick, ghost }.
function say(text, buttons = [], ms = 4500) {
  clearTimeout(hideTimer);
  bubbleText.textContent = text;
  chips.replaceChildren(...buttons.map((b) => {
    const btn = document.createElement('button');
    btn.className = `chip${b.ghost ? ' ghost' : ''}`;
    btn.textContent = b.label;
    btn.addEventListener('click', (e) => { e.stopPropagation(); b.onClick(); });
    return btn;
  }));
  bubble.hidden = false;
  if (!buttons.length && ms) hideTimer = setTimeout(() => { bubble.hidden = true; }, ms);
}

function hush() { bubble.hidden = true; chips.replaceChildren(); }

window.nibble.onSay((text) => { wake(); say(text); });

// ---------- Drag to move, click to open ----------
let drag = null;
buddyEl.addEventListener('pointerdown', (e) => {
  drag = { x: e.screenX, y: e.screenY, moved: 0 };
  buddyEl.setPointerCapture(e.pointerId);
});
buddyEl.addEventListener('pointermove', (e) => {
  if (!drag) return;
  const dx = e.screenX - drag.x, dy = e.screenY - drag.y;
  if (!dx && !dy) return;
  drag.moved += Math.abs(dx) + Math.abs(dy);
  drag.x = e.screenX; drag.y = e.screenY;
  window.nibble.move(dx, dy);
});
buddyEl.addEventListener('pointerup', () => {
  if (drag && drag.moved < 5) { wake(); window.nibble.click(); }
  drag = null;
});

// ---------- Drop files to fix them ----------
let dragDepth = 0;
document.addEventListener('dragenter', (e) => {
  e.preventDefault();
  if (busy) return;
  dragDepth++;
  wake();
  setState('hungry');
  say('Ooh, food! Drop it on me.', [], 0);
});
document.addEventListener('dragover', (e) => e.preventDefault());
document.addEventListener('dragleave', () => {
  dragDepth = Math.max(0, dragDepth - 1);
  if (!dragDepth && !busy) { setState('idle'); hush(); }
});
document.addEventListener('drop', async (e) => {
  e.preventDefault();
  dragDepth = 0;
  if (busy) return;
  const paths = [...e.dataTransfer.files].map((f) => window.nibble.pathFor(f)).filter(Boolean);
  const info = await window.nibble.drop(paths);
  if (!info.files.length) {
    setState('idle');
    return say(info.skipped ? "I can only eat pictures for now. PDFs are coming in Pro!" : 'Nothing to eat there.');
  }
  setState('hungry');
  const what = info.files.length === 1 ? 'this picture' : `${info.files.length} pictures`;
  const note = info.limited ? ` (Free fixes 1 at a time; Pro eats all ${info.total}.)` : '';
  say(`What should I do with ${what}?${note}`, [
    { label: 'Make JPG', onClick: () => run('jpg', info.files) },
    { label: 'Make PNG', onClick: () => run('png', info.files) },
    { label: 'Make WebP', onClick: () => run('webp', info.files) },
    { label: 'Shrink it', onClick: () => run('shrink', info.files) },
    { label: 'Never mind', ghost: true, onClick: () => { setState('idle'); hush(); } },
  ]);
});

async function run(action, files) {
  busy = true;
  setState('eating');
  say('Nom nom nom...', [], 0);
  const started = Date.now();
  const results = await window.nibble.act(action, files);
  await new Promise((r) => setTimeout(r, Math.max(0, 900 - (Date.now() - started))));
  busy = false;
  const ok = results.filter((r) => r.ok);
  if (!ok.length) {
    setState('idle');
    return say(`Yuck, I couldn't read that file. ${results[0]?.error || ''}`.trim(), [], 7000);
  }
  setState('happy');
  setTimeout(() => setState('idle'), 1200);
  const first = ok[0];
  let text = ok.length === 1 ? 'Done! Saved next to the original.' : `Done! Fixed ${ok.length} pictures.`;
  if (action === 'shrink') {
    const before = ok.reduce((s, r) => s + r.before, 0);
    const after = ok.reduce((s, r) => s + r.after, 0);
    text = after < before
      ? `Done! ${formatSize(before)} → ${formatSize(after)}.`
      : 'Done! It was already small, so I kept it tidy.';
  }
  say(text, [
    { label: 'Show me', onClick: () => { window.nibble.showInFolder(first.out); hush(); } },
    { label: 'Thanks!', ghost: true, onClick: hush },
  ]);
}

wake();
setTimeout(() => say("Hi, I'm Nibble! Drop a picture on me."), 600);
