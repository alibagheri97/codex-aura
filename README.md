# Codex Aura

Codex Aura is a Linux screensaver that shows what Codex is doing in VS Code. Watch light ribbons, glass bubbles, northern lights, a starfield, or nine classic scenes while you wait for a turn to finish.

![Codex Aura settings with an Aero Ribbons preview, scene picker, and idle controls](docs/settings.png)

[Full-screen view](#what-the-status-means) · [Aero Ribbons without the overlay](docs/ribbons.png)

## Install

Use a Linux desktop with a systemd user session. For automatic activation, use X11 with the XScreenSaver library (libXss). Wayland supports manual previews and settings.

Install Git, Python 3.11 or newer, and PySide6 (6.6 or newer in the 6.x series) with Qt WebEngine and Qt WebChannel through your distribution. The launcher and service use `/usr/bin/python3`. Run the following as your desktop user, without `sudo`.

```sh
git clone https://github.com/alibagheri97/codex-aura.git ~/Projects/codex-aura
cd ~/Projects/codex-aura
/usr/bin/python3 -c 'from PySide6 import QtWebEngineWidgets, QtWebChannel'
/usr/bin/python3 aura.py --install
~/.local/bin/codex-aura --preview
```

The installer starts a user service and enables it at login. Keep the checkout in place because the service runs directly from it. The screensaver starts after **5 minutes** of inactivity by default. Press a key, click, scroll, or move the mouse to dismiss it.

Open **Codex Aura** from your application menu or use the tray icon. The settings window includes live animation previews, an automatic activation switch, idle delay, speed, brightness, frame rate, rotation, active-turn-only activation, monitor selection, clock, and workspace visibility. Preferences save automatically.

## Controls

Run these as your desktop user, without `sudo`:

```sh
~/.local/bin/codex-aura --settings
~/.local/bin/codex-aura --preview
~/.local/bin/codex-aura --hide
~/.local/bin/codex-aura --pause
~/.local/bin/codex-aura --resume
~/.local/bin/codex-aura --status
~/.local/bin/codex-aura --set idle_minutes 5
~/.local/bin/codex-aura --set animation '"bubbles"'
~/.local/bin/codex-aura --set shuffle true
~/.local/bin/codex-aura --reload
```

`--pause` disables automatic activation and persists the choice. Manual preview still works. `--resume` enables it again. Preview never changes your idle delay or turns automation back on. Keeping the settings window open suspends automatic activation; close it to return to the background service.

## Service and files

```sh
systemctl --user status codex-aura.service
systemctl --user restart codex-aura.service
journalctl --user -u codex-aura.service -n 50
```

- Source: `~/Projects/codex-aura`
- Preferences: `~/.config/codex-aura/settings.json`
- User service: `~/.config/systemd/user/codex-aura.service`
- Application menu entry: `~/.local/share/applications/codex-aura.desktop`
- Login fallback: `~/.config/autostart/codex-aura.desktop`
- Animation plugins: `~/.local/share/codex-aura/animations/`
- Control socket: `$XDG_RUNTIME_DIR/codex-aura.sock` (your user only)

To stop the service and prevent it starting at login, disable both startup paths:

```sh
systemctl --user disable --now codex-aura.service
mv ~/.config/autostart/codex-aura.desktop ~/.config/autostart/codex-aura.desktop.disabled
```

The tray’s automatic screensaver switch is the easier way to keep Aura installed but inactive.

## What the status means

![Northern Lights screensaver showing the clock and one active Codex conversation](docs/screensaver.png)

*Both screenshots use sample Codex activity.*

Aura observes the local extension process and its session lifecycle events every two seconds. It scans for newly created sessions every six seconds. It shows **Working**, **Done**, **Waiting for you** when an observable input/approval request is pending, **Interrupted**, **Error**, **Ready**, and **Extension offline**. Several VS Code conversations can be active at once. Root CLI processes and spawned agent logs are excluded from the main conversation count.

“Done” means the latest observed Codex turn completed. It does not claim the project or every external command succeeded. A running turn with no new events for 15 minutes becomes **Uncertain**, because a quiet or stale log cannot establish whether it is still running. Some approval and extension UI states are not recorded in session logs, so Aura cannot identify every possible waiting condition.

The observer uses the session file format found in the installed extension. That format is an internal implementation detail and can change after Codex updates. If status detection stops working, update `codex_aura/status.py`; the animation and idle service remain independent.

The application only reads session logs and process metadata. It never opens credentials or the Codex state database, changes permissions, edits Codex/VS Code settings, starts another Codex app server, or sends requests to OpenAI. Prompt and answer text is not displayed or retained by Aura. Its Qt WebEngine pages block remote web requests. Custom animation scripts are local code you choose to install.

## Desktop behavior

Automatic activation uses the X11 global idle timer. The existing KDE screen lock and power settings remain in charge; Aura hides when the screen is locked and does not disable locking, dimming, or display sleep. If the desktop locks before the chosen idle delay, the screensaver will not appear over the lock screen. Wayland automatic idle detection is not implemented; manual previews and the settings window can still be used there.

The default renders on the primary monitor at 30 fps. Enable all monitors or choose 15/60 fps in preferences. Animations stop when their window is closed. Static status text moves slowly during the screensaver.

## Windows classics

Choose **Windows classics** above the animation cards. There are nine original recreations inspired by the [classic collection on Screensavers Planet](https://www.screensaversplanet.com/screensavers/themes/classic):

| Scene | What it does |
| --- | --- |
| 3D Pipes | Growing metallic pipe networks with rounded joints |
| 3D Maze | An automatically explored, generated maze with brick walls and a checkerboard floor |
| Mystify | Bouncing neon polygons and geometric trails |
| Beziers | Color-changing curves with fading trails |
| 3D Flower Box | A rotating, morphing, multicolored mesh |
| Flying Windows | Four-color window flags flying out of a black background |
| 3D Flying Objects | Rotating chrome rings, twisted ribbons, and exploding spheres |
| Starfield Simulation | White stars rushing out of a black sky |
| 3D Text | Rotating, extruded “Windows XP” lettering |

These are local Canvas recreations of the Windows 95–XP era. Every scene supports Aura’s motion speed, brightness, frame rate, Codex overlay, monitor selection, idle dismissal, and optional rotation. The four ambient scenes are still available under **Ambient**, and **All scenes** shows the complete collection. Thumbnails pause when scrolled out of view.

![3D Pipes scene](docs/pipes.png)

## Add animations

Each animation is one small folder with `manifest.json` and `scene.js`. Drop it into the user animation folder and click **Refresh collection**, or run `codex-aura --reload`. No changes to the Python application are required. See [the animation guide](docs/ANIMATIONS.md) and its ready-to-copy example.

## Verification

```sh
/usr/bin/python3 -m unittest discover -s tests -v
/usr/bin/python3 tests/gui_smoke.py
node tests/classic_geometry.mjs
```

The second command needs an active X11 desktop with the Codex extension running in VS Code and briefly opens test windows. It uses temporary preferences and verifies the real Qt bridge, all installed moving animations, saved controls, keyboard/mouse dismissal, lock handling, and idle activation. It does not write Codex state. The geometry checks additionally cover finite coordinates, rotation invariants, and reset/style transitions in the nine classic scenes.

The implementation follows the concepts in the [official Codex turn lifecycle documentation](https://learn.chatgpt.com/docs/app-server#turn-events), with local read-only detection instead of an app-server connection. The desktop bridge uses [Qt WebChannel](https://doc.qt.io/qtforpython-6/PySide6/QtWebChannel/QWebChannel.html) and [Qt WebEngine](https://doc.qt.io/qtforpython-6/PySide6/QtWebEngineWidgets/QWebEngineView.html).
