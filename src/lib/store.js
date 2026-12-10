// Tiny JSON settings store kept in the app's user-data folder.
const fs = require('fs');
const path = require('path');

const DEFAULTS = {
  isPro: false,
  license: null,
  buddyPos: null,
  clipboard: [],
  reminders: { breakOn: true, breakMins: 50, waterOn: true, waterMins: 90 },
  stats: { filesFixed: 0, bytesSaved: 0 },
};

class Store {
  constructor(dir) {
    this.file = path.join(dir, 'nibble.json');
    try {
      this.data = { ...DEFAULTS, ...JSON.parse(fs.readFileSync(this.file, 'utf8')) };
    } catch {
      this.data = structuredClone(DEFAULTS);
    }
  }
  get(key) { return this.data[key]; }
  set(key, value) {
    this.data[key] = value;
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.flush(), 300);
  }
  flush() {
    fs.mkdirSync(path.dirname(this.file), { recursive: true });
    fs.writeFileSync(this.file, JSON.stringify(this.data, null, 2));
  }
}

module.exports = { Store };
