# Nibble

Drop a file, get it fixed. Nibble is a small, polished disc that sits on your desktop and handles
everyday file tasks **offline**. Your files never leave your computer.

![The Nibble disc and its action card](docs/preview-disc.png)
![The Nibble panel in dark and light](docs/preview-panel.png)

## Free version (this build)

- Drag an image onto the disc: convert to JPG, PNG or WebP, or reduce its file size. iPhone HEIC photos work.
- Clipboard history (last 20 copies), searchable, click to copy again.
- Stretch-break and drink-water reminders.
- Click the disc to open the panel; drag it anywhere on screen; tray icon to hide or quit.
- Dark design by default, with a light theme that follows the system setting.

Pro (planned, one-time price): folders at once, PDF tools, screenshot to text, background
remover, unlimited clipboard, bill and subscription reminders, Downloads clean-up.

## Run it

```
npm install
npm start
```

## Test

```
npm test
```

Test-only switches: `NIBBLE_OPAQUE=1` (virtual screens cannot draw see-through windows),
`NIBBLE_NO_TRAY=1`, `NIBBLE_NO_CLIP=1` (virtual screens have no clipboard owner, so polling stalls).
