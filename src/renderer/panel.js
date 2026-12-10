// The Nibble panel: stats, clipboard history, reminders and the Pro page.
const $ = (id) => document.getElementById(id);
let state;

function formatSize(bytes) {
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  if (bytes < 1024 ** 3) return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
  return `${(bytes / 1024 ** 3).toFixed(2)} GB`;
}

// Tabs
document.querySelectorAll('nav button').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('nav button').forEach((b) => b.setAttribute('aria-selected', b === btn));
    document.querySelectorAll('.tab').forEach((s) => { s.hidden = s.id !== btn.dataset.tab; });
  });
});

function renderClipboard() {
  const q = $('clip-search').value.trim().toLowerCase();
  const items = state.clipboard.filter((c) => !q || c.text.toLowerCase().includes(q));
  $('clip-note').textContent = state.isPro
    ? `${state.clipboard.length} saved items`
    : `Last ${state.clipboardLimit} copies kept. Pro keeps everything.`;
  if (!items.length) {
    const li = document.createElement('li');
    li.className = 'empty';
    li.textContent = q ? 'No matches.' : 'Copy some text and it will appear here.';
    return $('clip-list').replaceChildren(li);
  }
  $('clip-list').replaceChildren(...items.map((c) => {
    const li = document.createElement('li');
    li.textContent = c.text;
    li.title = 'Click to copy again';
    li.addEventListener('click', () => window.nibble.copy(c.text));
    return li;
  }));
}

function render(s) {
  state = s;
  $('plan').textContent = s.isPro ? 'Pro · works offline' : 'Free version · works offline';
  $('stat-files').textContent = s.stats.filesFixed;
  $('stat-saved').textContent = formatSize(s.stats.bytesSaved);
  renderClipboard();
  const f = $('rem-form');
  if (!f.contains(document.activeElement)) {
    f.breakOn.checked = s.reminders.breakOn;
    f.breakMins.value = s.reminders.breakMins;
    f.waterOn.checked = s.reminders.waterOn;
    f.waterMins.value = s.reminders.waterMins;
  }
}

$('clip-search').addEventListener('input', renderClipboard);
$('clip-clear').addEventListener('click', () => window.nibble.clearClipboard());
$('rem-form').addEventListener('submit', (e) => {
  e.preventDefault();
  const f = e.target;
  window.nibble.setReminders({
    breakOn: f.breakOn.checked, breakMins: f.breakMins.value,
    waterOn: f.waterOn.checked, waterMins: f.waterMins.value,
  });
  f.querySelector('button').blur();
  $('rem-saved').hidden = false;
  setTimeout(() => { $('rem-saved').hidden = true; }, 1500);
});

window.nibble.onState(render);
window.nibble.getState().then(render);
