// Pro unlock with a Polar license key. The key is activated once for this
// computer, then re-checked now and then when the computer is online.
// Being offline never removes Pro; only Polar saying the key is not valid does.
const os = require('os');
const config = require('../config');

const ERRORS = {
  notFound: 'That key was not found. Check it and try again.',
  refused: 'This key is turned off, or already used on its 3 computers. Remove one in your Polar account and try again.',
  offline: 'Could not reach the license server. Connect to the internet once to activate.',
  notReady: 'Pro is not on sale yet.',
};

async function call(path, body, fetchImpl) {
  let res;
  try {
    res = await fetchImpl(`${config.POLAR_API}${path}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ organization_id: config.POLAR_ORG_ID, ...body }),
      signal: AbortSignal.timeout(15000),
    });
  } catch {
    return { offline: true };
  }
  let data = null;
  try { data = await res.json(); } catch { /* empty body */ }
  return { status: res.status, data };
}

function cleanKey(key) {
  return String(key || '').trim().replace(/\s+/g, '');
}

async function activate(rawKey, { fetchImpl = fetch, label = os.hostname() } = {}) {
  if (!config.POLAR_ORG_ID) return { ok: false, error: ERRORS.notReady };
  const key = cleanKey(rawKey);
  if (!key) return { ok: false, error: ERRORS.notFound };
  const r = await call('/v1/customer-portal/license-keys/activate', { key, label: label.slice(0, 100) }, fetchImpl);
  if (r.offline) return { ok: false, error: ERRORS.offline };
  if (r.status === 404 || r.status === 422) return { ok: false, error: ERRORS.notFound };
  if (r.status !== 200 || !r.data?.id) return { ok: false, error: ERRORS.refused };
  const v = await validate({ key, activationId: r.data.id }, { fetchImpl });
  if (v.state === 'invalid') return { ok: false, error: ERRORS.refused };
  return { ok: true, license: { key, activationId: r.data.id, checkedAt: Date.now() } };
}

// state: 'valid', 'invalid' (Polar says no) or 'offline' (could not ask).
async function validate(license, { fetchImpl = fetch } = {}) {
  const r = await call('/v1/customer-portal/license-keys/validate', { key: license.key, activation_id: license.activationId }, fetchImpl);
  if (r.offline || r.status >= 500 || r.status === 429) return { state: 'offline' };
  if (r.status === 200 && r.data?.status === 'granted') {
    const expired = r.data.expires_at && Date.parse(r.data.expires_at) < Date.now();
    return { state: expired ? 'invalid' : 'valid' };
  }
  return { state: 'invalid' };
}

async function deactivate(license, { fetchImpl = fetch } = {}) {
  const r = await call('/v1/customer-portal/license-keys/deactivate', { key: license.key, activation_id: license.activationId }, fetchImpl);
  return { ok: !r.offline && (r.status === 204 || r.status === 200 || r.status === 404) };
}

function dueForCheck(license, now = Date.now()) {
  return !license.checkedAt || now - license.checkedAt > config.RECHECK_DAYS * 86400000;
}

function maskKey(key) {
  return key.length > 8 ? `${key.slice(0, 4)}…${key.slice(-4)}` : key;
}

module.exports = { activate, validate, deactivate, dueForCheck, maskKey, ERRORS };
