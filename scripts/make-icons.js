// Renders the app icon (build/icon.png, 1024x1024) from vector art.
// electron-builder turns it into the Mac .icns and Windows .ico files.
const path = require('path');
const sharp = require('sharp');

const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024">
  <defs>
    <radialGradient id="tile" cx="30%" cy="18%" r="95%">
      <stop offset="0" stop-color="#2a313c"/><stop offset=".6" stop-color="#12161c"/><stop offset="1" stop-color="#07090c"/>
    </radialGradient>
    <linearGradient id="edge" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#f4e4bc" stop-opacity=".55"/><stop offset=".5" stop-color="#b8945a" stop-opacity=".15"/><stop offset="1" stop-color="#e9d3a0" stop-opacity=".45"/>
    </linearGradient>
    <radialGradient id="body" cx="36%" cy="28%" r="85%">
      <stop offset="0" stop-color="#434c5b"/><stop offset=".5" stop-color="#1a1f28"/><stop offset="1" stop-color="#0a0d12"/>
    </radialGradient>
    <linearGradient id="gold" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#f6e7c2"/><stop offset=".45" stop-color="#bb975c"/><stop offset=".75" stop-color="#ecd6a4"/><stop offset="1" stop-color="#a7834b"/>
    </linearGradient>
    <radialGradient id="sheen" cx="35%" cy="22%" r="45%">
      <stop offset="0" stop-color="#fff" stop-opacity=".2"/><stop offset="1" stop-color="#fff" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="halo" cx="50%" cy="52%" r="50%">
      <stop offset=".55" stop-color="#d8b878" stop-opacity=".22"/><stop offset="1" stop-color="#d8b878" stop-opacity="0"/>
    </radialGradient>
    <mask id="bite"><rect width="1024" height="1024" fill="#fff"/><circle cx="676" cy="356" r="104" fill="#000"/></mask>
    <clipPath id="disc"><circle cx="500" cy="532" r="250"/></clipPath>
  </defs>
  <rect x="100" y="100" width="824" height="824" rx="186" fill="url(#tile)"/>
  <rect x="102" y="102" width="820" height="820" rx="184" fill="none" stroke="url(#edge)" stroke-width="4"/>
  <circle cx="500" cy="532" r="330" fill="url(#halo)"/>
  <g mask="url(#bite)">
    <circle cx="500" cy="532" r="250" fill="url(#body)"/>
    <circle cx="500" cy="532" r="250" fill="url(#sheen)"/>
    <circle cx="500" cy="532" r="243" fill="none" stroke="url(#gold)" stroke-width="12"/>
  </g>
  <circle cx="676" cy="356" r="110" fill="none" stroke="url(#gold)" stroke-width="12" clip-path="url(#disc)"/>
  <circle cx="482" cy="550" r="30" fill="url(#gold)"/>
</svg>`;

sharp(Buffer.from(svg)).resize(1024, 1024).png()
  .toFile(path.join(__dirname, '..', 'build', 'icon.png'))
  .then(() => console.log('build/icon.png written'));
