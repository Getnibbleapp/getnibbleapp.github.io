# Nibble

Drop a file, get it fixed. Nibble is a small creature that lives on your desktop and fixes
everyday file problems **offline**. Your files never leave your computer.

## Free version (this build)

- Drag a picture onto Nibble: convert to JPG, PNG or WebP, or shrink it. iPhone HEIC photos work.
- Clipboard history (last 20 copies), searchable, click to copy again.
- Stretch-break and drink-water reminders.
- Click Nibble to open the panel; drag it anywhere on screen; tray icon to hide or quit.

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
