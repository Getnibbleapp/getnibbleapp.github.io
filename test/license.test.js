const test = require('node:test');
const assert = require('node:assert');
const http = require('http');

// A stand-in for Polar's customer-portal license endpoints.
const KEYS = { 'NIB-GOOD': 'granted', 'NIB-OFF': 'disabled' };
let activations = 0;
const server = http.createServer((req, res) => {
  let body = '';
  req.on('data', (c) => { body += c; });
  req.on('end', () => {
    const b = JSON.parse(body || '{}');
    const send = (code, data) => { res.writeHead(code, { 'content-type': 'application/json' }); res.end(data ? JSON.stringify(data) : ''); };
    if (b.organization_id !== 'org-1') return send(422, { detail: 'bad org' });
    const status = KEYS[b.key];
    if (!status) return send(404, { detail: 'not found' });
    if (req.url.endsWith('/activate')) {
      if (status !== 'granted' || activations >= 3) return send(403, { detail: 'limit' });
      activations += 1;
      return send(200, { id: `act-${activations}`, label: b.label });
    }
    if (req.url.endsWith('/validate')) return send(200, { status, expires_at: null });
    if (req.url.endsWith('/deactivate')) { activations -= 1; return send(204); }
    return send(404);
  });
});

let license;
test.before(async () => {
  await new Promise((r) => server.listen(0, r));
  process.env.NIBBLE_POLAR_API = `http://127.0.0.1:${server.address().port}`;
  process.env.NIBBLE_POLAR_ORG = 'org-1';
  license = require('../src/lib/license');
});
test.after(() => server.close());

test('activates a good key and keeps the activation', async () => {
  const r = await license.activate('  NIB-GOOD \n', { label: 'Test Mac' });
  assert.equal(r.ok, true);
  assert.equal(r.license.key, 'NIB-GOOD');
  assert.match(r.license.activationId, /^act-/);
  assert.equal((await license.validate(r.license)).state, 'valid');
  assert.equal((await license.deactivate(r.license)).ok, true);
});

test('explains a wrong or disabled key', async () => {
  assert.equal((await license.activate('NIB-NOPE')).error, license.ERRORS.notFound);
  assert.equal((await license.activate('NIB-OFF')).error, license.ERRORS.refused);
  assert.equal((await license.validate({ key: 'NIB-OFF', activationId: 'x' })).state, 'invalid');
});

test('refuses a fourth computer', async () => {
  for (let i = 0; i < 3; i++) assert.equal((await license.activate('NIB-GOOD')).ok, true);
  assert.equal((await license.activate('NIB-GOOD')).error, license.ERRORS.refused);
});

test('being offline never counts as an invalid key', async () => {
  const offline = async () => { throw new Error('ENOTFOUND'); };
  assert.equal((await license.validate({ key: 'NIB-GOOD', activationId: 'a' }, { fetchImpl: offline })).state, 'offline');
  assert.equal((await license.activate('NIB-GOOD', { fetchImpl: offline })).error, license.ERRORS.offline);
});

test('re-checks only after a week', () => {
  const now = Date.now();
  assert.equal(license.dueForCheck({ checkedAt: now - 86400000 }, now), false);
  assert.equal(license.dueForCheck({ checkedAt: now - 8 * 86400000 }, now), true);
  assert.equal(license.maskKey('NIBBLE-1234-ABCD'), 'NIBB…ABCD');
});
