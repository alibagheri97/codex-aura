# Adding an animation

Animations are independent Canvas 2D modules. Add as many as you like without changing Python code.

1. Open the settings window and click **Add your own** to open `~/.local/share/codex-aura/animations/`.
2. Put a folder containing `manifest.json` and `scene.js` there.
3. Click **Refresh collection** in settings, or run `~/.local/bin/codex-aura --reload`.
4. Select the new card. Rotation will include it automatically.

Copy the example to get started:

```sh
mkdir -p ~/.local/share/codex-aura/animations
cp -r docs/example-animation ~/.local/share/codex-aura/animations/calm-orbit
~/.local/bin/codex-aura --reload
```

## Manifest

```json
{
  "id": "calm-orbit",
  "name": "Calm Orbit",
  "description": "A slow orbit of soft light.",
  "tag": "CUSTOM",
  "collection": "ambient",
  "accent": "#a5e3d6",
  "script": "scene.js"
}
```

Set `collection` to `classic` to put the card in Windows classics, or leave it out to use Ambient. The id uses lowercase letters, numbers, underscores, or hyphens. The script must be inside the same folder. The UI discovers manifests and loads the script locally. A user animation with the same id as a built-in overrides it; use a distinct id to add a new card.

## Module contract

```js
Aura.register('calm-orbit', ({ canvas, ctx }) => ({
  draw({ width, height, time, delta, status, settings, small }) {
    // Draw a complete frame in CSS pixels.
    // time already includes the user's animation speed.
    // Respect settings.brightness (0.15–1).
  },
  resize(width, height) { /* optional */ },
  destroy() { /* optional cleanup */ }
}));
```

`status.state` can be `running`, `done`, `waiting`, `paused`, `error`, `ready`, `offline`, or `unknown`. It also exposes aggregate counts and project names when observing the local extension. Do not send this data off the machine.

The renderer supplies Canvas 2D context scaling, high DPI handling, timing, frame caps, visibility pauses, and error containment. Thumbnails receive `small: true` and render at 10 fps; use fewer particles there. Full-size scenes use the configured 15–60 fps. Each display has its own animation instance. Context changes are saved/restored around each draw, but an animation must paint its own background. Use the provided `time` instead of creating extra animation loops or timers.

Keep the center-lower part of the scene calm: the main status text sits there. Avoid external resources. Remote requests are blocked, and the desktop loads only local UI assets and animation folders. Install scripts you trust; animations execute local JavaScript in the same screen as the settings bridge.
