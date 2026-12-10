// The Nibble panel: overview, clipboard history, reminders and the Pro page.
const $ = (id) => document.getElementById(id);
const INTERVALS = [15, 20, 30, 45, 50, 60, 90, 120];
let state;

function formatSize(bytes) {
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  if (bytes < 1024 ** 3) return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
  return `${(bytes / 1024 ** 3).toFixed(2)} GB`;
}

function timeAgo(ms) {
  const s = Math.round((Date.now() - ms) / 1000);
  if (s < 60) return 'Just now';
  if (s < 3600) return `${Math.round(s / 60)} min ago`;
  if (s < 86400) return `${Math.round(s / 3600)} h ago`;
  return new Date(ms).toLocaleDateString();
}

function intervalLabel(m) {
  return m < 60 ? `${m} min` : m % 60 ? `${Math.floor(m / 60)} h ${m % 60} min` : `${m / 60} h`;
}

// Tabs
document.querySelectorAll('.tabs button').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.tabs button').forEach((b) => b.setAttribute('aria-selected', b === btn));
    document.querySelectorAll('.tab').forEach((s) => { s.hidden = s.id !== btn.dataset.tab; });
  });
});

function selectTab(name) {
  document.querySelector(`.tabs button[data-tab="${name}"]`)?.click();
}
window.nibble.onTab(selectTab);

// Reminder interval menus
document.querySelectorAll('select[data-key]').forEach((sel) => {
  sel.replaceChildren(...INTERVALS.map((m) => new Option(`Every ${intervalLabel(m)}`, m)));
});

function renderClipboard() {
  const q = $('clip-search').value.trim().toLowerCase();
  const items = state.clipboard.filter((c) => !q || c.text.toLowerCase().includes(q));
  $('clip-note').textContent = state.isPro
    ? `${state.clipboard.length} items`
    : `Keeps your last ${state.clipboardLimit} · unlimited with Pro`;
  if (!items.length) {
    const li = document.createElement('li');
    li.className = 'empty';
    li.textContent = q ? 'No matches.' : 'Text you copy will appear here.';
    return $('clip-list').replaceChildren(li);
  }
  $('clip-list').replaceChildren(...items.map((c) => {
    const li = document.createElement('li');
    const txt = document.createElement('div');
    txt.className = 'txt';
    txt.textContent = c.text;
    const meta = document.createElement('div');
    meta.className = 'meta';
    const when = document.createElement('span');
    when.textContent = timeAgo(c.at);
    const copy = document.createElement('span');
    copy.className = 'copy';
    copy.textContent = 'Copy';
    meta.append(when, copy);
    li.append(txt, meta);
    li.title = 'Click to copy';
    li.addEventListener('click', () => {
      window.nibble.copy(c.text);
      copy.textContent = 'Copied';
      setTimeout(() => { copy.textContent = 'Copy'; }, 1200);
    });
    return li;
  }));
}

function render(s) {
  state = s;
  $('plan').textContent = s.isPro ? 'Pro' : 'Free';
  $('plan').classList.toggle('pro', s.isPro);
  $('pro-buy').hidden = s.isPro;
  $('key-form').hidden = s.isPro;
  $('pro-on').hidden = !s.isPro;
  $('key-hint').textContent = s.licenseHint ? `Key ${s.licenseHint}` : '';
  $('buy').disabled = !s.canBuy;
  $('buy').textContent = s.canBuy ? 'Buy Pro, $9.99' : 'Available at launch';
  $('stat-files').textContent = s.stats.filesFixed.toLocaleString();
  $('stat-saved').textContent = formatSize(s.stats.bytesSaved);
  renderClipboard();
  document.querySelectorAll('[data-key]').forEach((el) => {
    const v = s.reminders[el.dataset.key];
    if (el.type === 'checkbox') el.checked = v;
    else {
      if (![...el.options].some((o) => Number(o.value) === v)) el.add(new Option(`Every ${intervalLabel(v)}`, v));
      el.value = v;
    }
  });
}

// Reminders save as soon as they change.
document.querySelectorAll('[data-key]').forEach((el) => {
  el.addEventListener('change', () => {
    const r = {};
    document.querySelectorAll('[data-key]').forEach((x) => {
      r[x.dataset.key] = x.type === 'checkbox' ? x.checked : Number(x.value);
    });
    window.nibble.setReminders(r);
    $('rem-saved').textContent = 'Saved';
    setTimeout(() => { $('rem-saved').textContent = ''; }, 1400);
  });
});

$('clip-search').addEventListener('input', renderClipboard);
$('clip-clear').addEventListener('click', () => window.nibble.clearClipboard());

window.nibble.onState(render);
window.nibble.getState().then(render);

// ---------- Pro: buy and activate ----------
$('buy').addEventListener('click', () => window.nibble.buy());
$('key-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const btn = $('key-go');
  const msg = $('key-msg');
  btn.disabled = true;
  btn.textContent = 'Checking';
  msg.textContent = '';
  msg.classList.remove('bad');
  const r = await window.nibble.activate($('key').value);
  btn.disabled = false;
  btn.textContent = 'Activate';
  if (!r.ok) { msg.textContent = r.error; msg.classList.add('bad'); $('key').focus(); return; }
  $('key').value = '';
});
$('key-remove').addEventListener('click', async () => {
  $('key-remove').disabled = true;
  await window.nibble.removeLicense();
  $('key-remove').disabled = false;
});
