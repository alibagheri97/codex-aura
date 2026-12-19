from __future__ import annotations

import argparse
import json
import os
from pathlib import Path
import signal
import subprocess
import sys
import time

from PySide6.QtCore import QCoreApplication, QEvent, QLockFile, QObject, QThread, QTimer, QUrl, Qt, Signal, Slot
from PySide6.QtNetwork import QLocalServer, QLocalSocket

from .config import ROOT, animations, config_path, load, save, validate
from .idle import IdlePolicy, X11Idle
from .status import CodexMonitor


def runtime_paths():
    directory = Path(os.environ.get("XDG_RUNTIME_DIR", f"/tmp/codex-aura-{os.getuid()}"))
    directory.mkdir(mode=0o700, parents=True, exist_ok=True)
    if directory.stat().st_uid != os.getuid():
        raise RuntimeError("The runtime directory belongs to another user.")
    return directory / "codex-aura.sock", directory / "codex-aura.lock"


def request(command: dict, timeout: int = 10000):
    app = QCoreApplication.instance() or QCoreApplication([])
    socket = QLocalSocket()
    socket.connectToServer(str(runtime_paths()[0]))
    if not socket.waitForConnected(timeout):
        return None
    socket.write(json.dumps(command).encode() + b"\n")
    socket.flush()
    data = b""
    deadline = time.monotonic() + timeout / 1000
    while b"\n" not in data and time.monotonic() < deadline:
        if socket.bytesAvailable() or socket.waitForReadyRead(max(1, int((deadline - time.monotonic()) * 1000))):
            data += bytes(socket.readAll())
        else:
            break
    socket.disconnectFromServer()
    try:
        return json.loads(data.split(b"\n")[0])
    except (ValueError, IndexError):
        return {"ok": False, "error": "The service did not respond in time."}


class StatusWorker(QThread):
    updated = Signal(dict)

    def run(self):
        monitor = CodexMonitor()
        while not self.isInterruptionRequested():
            try:
                self.updated.emit(monitor.snapshot())
            except Exception as error:
                self.updated.emit({"state": "unknown", "label": "A quiet moment.", "detail": "Status is temporarily unavailable", "connected": False, "active_count": 0, "waiting_count": 0, "sessions": [], "warning": str(error), "source": "Read-only local VS Code session events"})
            for _ in range(20):
                if self.isInterruptionRequested():
                    return
                self.msleep(100)


class Bridge(QObject):
    changed = Signal(str)

    def __init__(self, controller):
        super().__init__(controller)
        self.controller = controller

    @Slot(result=str)
    def bootstrap(self):
        return json.dumps(self.controller.payload())

    @Slot(str, result=str)
    def saveSettings(self, raw):
        try:
            self.controller.update_settings(json.loads(raw))
            return json.dumps({"ok": True})
        except (ValueError, OSError) as error:
            return json.dumps({"ok": False, "error": str(error)})

    @Slot(str)
    def action(self, action):
        c = self.controller
        if action == "preview":
            c.show_saver(manual=True)
        elif action == "hide":
            c.hide_saver()
        elif action == "settings":
            c.open_settings()
        elif action == "animations":
            from PySide6.QtGui import QDesktopServices
            directory = Path.home() / ".local/share/codex-aura/animations"
            directory.mkdir(parents=True, exist_ok=True)
            QDesktopServices.openUrl(QUrl.fromLocalFile(str(directory)))
        elif action == "reload":
            c.catalog = animations()
            c.publish()


class Controller(QObject):
    def __init__(self, app, *, capture=False):
        super().__init__(app)
        self.app = app
        self.capture = capture
        self.catalog = animations()
        self.config_warning = ""
        try:
            self.settings = load()
        except (ValueError, OSError) as error:
            from .config import DEFAULTS
            self.settings = dict(DEFAULTS, enabled=False)
            self.config_warning = f"Automatic activation paused: {error}"
        if self.settings["animation"] not in {item["id"] for item in self.catalog}:
            self.settings["animation"] = "ribbons"
        self.status = {"state": "ready", "label": "Connecting the dots.", "detail": "Looking for VS Code", "sessions": [], "active_count": 0, "connected": False, "warning": ""}
        self.bridge = Bridge(self)
        self.window = None
        self.overlays = []
        self.shown_at = 0.0
        self.last_idle = None
        self.last_mouse = None
        self.policy = IdlePolicy()
        self.idle = X11Idle()
        self.shutting_down = False
        self.clients = set()
        self.tray = None
        self.server = None
        self.worker = StatusWorker(self)
        self.worker.updated.connect(self.status_changed)
        self.worker.start()
        from PySide6.QtDBus import QDBusConnection, QDBusInterface
        self.lock = QDBusInterface("org.freedesktop.ScreenSaver", "/ScreenSaver", "org.freedesktop.ScreenSaver", QDBusConnection.sessionBus(), self)
        self.lock.setTimeout(250)
        self.locked = False
        self.last_lock_check = 0.0
        self.timer = QTimer(self)
        self.timer.setInterval(200)
        self.timer.timeout.connect(self.tick)
        if not capture:
            self.timer.start()
            self.setup_tray()
        self.app.aboutToQuit.connect(self.cleanup)

    def setup_server(self):
        path, _ = runtime_paths()
        self.server = QLocalServer(self)
        self.server.setSocketOptions(QLocalServer.SocketOption.UserAccessOption)
        QLocalServer.removeServer(str(path))
        if not self.server.listen(str(path)):
            raise RuntimeError(self.server.errorString())
        self.server.newConnection.connect(self.accept_connections)

    def accept_connections(self):
        while self.server.hasPendingConnections():
            client = self.server.nextPendingConnection()
            self.clients.add(client)
            client.setProperty("buffer", b"")
            client.readyRead.connect(lambda client=client: self.read_command(client))
            client.disconnected.connect(lambda client=client: self.release_client(client))
            if client.bytesAvailable():
                self.read_command(client)

    def release_client(self, client):
        self.clients.discard(client)
        client.deleteLater()

    def read_command(self, client):
        data = client.property("buffer") + bytes(client.readAll())
        if len(data) > 16384:
            client.disconnectFromServer()
            return
        if b"\n" not in data:
            client.setProperty("buffer", data)
            return
        try:
            command = json.loads(data.split(b"\n")[0])
            action = command.get("action")
            if action == "settings":
                self.open_settings()
            elif action in {"preview", "show"}:
                self.show_saver(manual=True)
            elif action == "hide":
                self.hide_saver()
            elif action == "pause":
                self.update_settings(dict(self.settings, enabled=False))
            elif action == "resume":
                self.update_settings(dict(self.settings, enabled=True))
            elif action == "set":
                self.update_settings(dict(self.settings, **{command["key"]: command["value"]}))
            elif action == "reload":
                self.catalog = animations()
                self.settings = load()
                self.publish()
            elif action == "quit":
                QTimer.singleShot(100, self.app.quit)
            elif action != "status":
                raise ValueError("Unknown command.")
            response = {"ok": True, "enabled": self.settings["enabled"], "visible": bool(self.overlays), "idle_seconds": self.idle.seconds(), "status": self.status, "settings": self.settings}
        except (ValueError, OSError, KeyError, TypeError) as error:
            response = {"ok": False, "error": str(error)}
        client.write(json.dumps(response).encode() + b"\n")
        client.flush()
        client.disconnectFromServer()

    def payload(self):
        return {"settings": self.settings, "status": self.status, "animations": self.catalog, "diagnostic": self.config_warning or self.idle.error, "version": "1.0.0"}

    def publish(self):
        self.bridge.changed.emit(json.dumps(self.payload()))
        if self.tray:
            state = self.status.get("state", "ready").capitalize()
            self.tray.setToolTip(f"Codex Aura · {state} · Auto {'on' if self.settings['enabled'] else 'paused'}")
            self.auto_action.setChecked(self.settings["enabled"])

    @Slot(dict)
    def status_changed(self, value):
        self.status = value
        self.publish()

    def update_settings(self, value):
        self.settings = save(validate(value, {item["id"] for item in self.catalog}))
        self.config_warning = ""
        if not self.settings["enabled"]:
            self.hide_saver()
        self.publish()

    def setup_tray(self):
        from PySide6.QtGui import QAction, QIcon
        from PySide6.QtWidgets import QMenu, QSystemTrayIcon
        self.tray = QSystemTrayIcon(QIcon(str(ROOT / "web/icon.svg")), self)
        menu = QMenu()
        menu.addAction("Open Codex Aura", self.open_settings)
        menu.addAction("Preview animation", lambda: self.show_saver(manual=True))
        self.auto_action = QAction("Automatic screensaver", menu)
        self.auto_action.setCheckable(True)
        self.auto_action.setChecked(self.settings["enabled"])
        self.auto_action.triggered.connect(lambda checked: self.update_settings(dict(self.settings, enabled=checked)))
        menu.addAction(self.auto_action)
        menu.addSeparator()
        menu.addAction("Quit", self.app.quit)
        self.tray.setContextMenu(menu)
        self.tray.activated.connect(lambda reason: self.open_settings() if reason == QSystemTrayIcon.ActivationReason.Trigger else None)
        self.tray.show()
        self.menu = menu

    def make_window(self, mode):
        from PySide6.QtGui import QIcon
        from PySide6.QtWidgets import QMainWindow
        from PySide6.QtWebChannel import QWebChannel
        from PySide6.QtWebEngineCore import QWebEnginePage, QWebEngineProfile, QWebEngineSettings, QWebEngineUrlRequestInterceptor
        from PySide6.QtWebEngineWidgets import QWebEngineView
        controller = self

        class LocalOnly(QWebEngineUrlRequestInterceptor):
            def interceptRequest(self, info):
                url = info.requestUrl()
                if url.scheme() in {"http", "https", "ws", "wss", "ftp"}:
                    info.block(True)
                elif url.scheme() == "file":
                    path = Path(url.toLocalFile()).resolve()
                    permitted = [ROOT / "web", Path.home() / ".local/share/codex-aura/animations"]
                    if not any(path.is_relative_to(base.resolve()) for base in permitted):
                        info.block(True)

        class Page(QWebEnginePage):
            def acceptNavigationRequest(self, url, navigation_type, is_main_frame):
                return url.scheme() in {"file", "qrc", "about", "data"}

            def javaScriptConsoleMessage(self, level, message, line, source):
                if level == QWebEnginePage.JavaScriptConsoleMessageLevel.ErrorMessageLevel:
                    print(f"Aura UI: {Path(source).name}:{line}: {message[:300]}", file=sys.stderr)

        class Window(QMainWindow):
            def keyPressEvent(self, event):
                if mode == "saver":
                    controller.hide_saver()
                    event.accept()
                else:
                    super().keyPressEvent(event)

            def closeEvent(self, event):
                if controller.shutting_down or controller.capture:
                    event.accept()
                else:
                    event.ignore()
                    if mode == "saver":
                        controller.hide_saver()
                    else:
                        self.hide()
                        controller.policy.reset()

        window = Window()
        window.setWindowTitle("Codex Aura" if mode == "settings" else "Codex Aura · Preview")
        window.setWindowIcon(QIcon(str(ROOT / "web/icon.svg")))
        window.setMinimumSize(880, 660)
        window.resize(1200, 850)
        view = QWebEngineView(window)
        profile = QWebEngineProfile(window)
        interceptor = LocalOnly(profile)
        profile.setUrlRequestInterceptor(interceptor)
        page = Page(profile, view)
        view.setPage(page)
        page.setBackgroundColor(Qt.GlobalColor.black)
        page.settings().setAttribute(QWebEngineSettings.WebAttribute.LocalContentCanAccessRemoteUrls, False)
        channel = QWebChannel(page)
        channel.registerObject("aura", self.bridge)
        page.setWebChannel(channel)
        view.setContextMenuPolicy(Qt.ContextMenuPolicy.NoContextMenu)
        window.setCentralWidget(view)
        if mode == "saver":
            from PySide6.QtGui import QShortcut
            window.escape = QShortcut(Qt.Key.Key_Escape, window)
            window.escape.activated.connect(self.hide_saver)
        url = QUrl.fromLocalFile(str(ROOT / "web/index.html"))
        url.setQuery("mode=" + mode)
        view.load(url)
        window.view, window.profile, window.page, window.channel, window.interceptor = view, profile, page, channel, interceptor
        return window

    def open_settings(self):
        self.hide_saver()
        if self.window is None:
            self.window = self.make_window("settings")
        self.window.showNormal()
        self.window.raise_()
        self.window.activateWindow()
        self.policy.reset()

    def show_saver(self, manual=False):
        from PySide6.QtGui import QCursor
        if self.overlays or self.is_locked():
            return
        if self.window and self.window.isVisible() and not manual:
            return
        self.shown_at = time.monotonic()
        self.last_idle = self.idle.seconds()
        self.last_mouse = QCursor.pos()
        screens = self.app.screens() if self.settings["all_screens"] else [self.app.primaryScreen()]
        for screen in screens:
            window = self.make_window("saver")
            window.setWindowFlags(Qt.WindowType.FramelessWindowHint | Qt.WindowType.WindowStaysOnTopHint | Qt.WindowType.Tool)
            window.setGeometry(screen.geometry())
            window.setScreen(screen)
            window.view.setCursor(Qt.CursorShape.BlankCursor)
            window.showFullScreen()
            window.activateWindow()
            self.overlays.append(window)

    def hide_saver(self):
        if not self.overlays:
            return
        for window in self.overlays:
            window.hide()
            window.deleteLater()
        self.overlays.clear()
        self.policy.reset()

    def is_locked(self):
        now = time.monotonic()
        if now - self.last_lock_check >= 1:
            self.last_lock_check = now
            if self.lock.isValid():
                message = self.lock.call("GetActive")
                arguments = message.arguments()
                if arguments and isinstance(arguments[0], bool):
                    self.locked = arguments[0]
        return self.locked

    def tick(self):
        from PySide6.QtGui import QCursor
        idle = self.idle.seconds()
        now = time.monotonic()
        if self.overlays:
            if self.is_locked():
                self.hide_saver()
                return
            if now - self.shown_at > 0.75:
                moved = self.last_mouse is not None and (QCursor.pos() - self.last_mouse).manhattanLength() > 6
                activity = idle is not None and self.last_idle is not None and idle + 0.3 < self.last_idle
                if moved or activity:
                    self.hide_saver()
                    return
            self.last_idle = idle
        elif self.policy.should_show(idle, self.settings, now=now, locked=self.is_locked(), settings_open=bool(self.window and self.window.isVisible()), running=self.status.get("state") in {"running", "waiting"}):
            self.show_saver()

    def cleanup(self):
        self.shutting_down = True
        self.timer.stop()
        self.worker.requestInterruption()
        self.worker.wait(10000)
        self.idle.close()
        if self.tray:
            self.tray.hide()
        if self.server:
            self.server.close()
        for window in list(self.overlays) + ([self.window] if self.window else []):
            window.close()
            window.deleteLater()


def install():
    home = Path.home()
    unit = home / ".config/systemd/user/codex-aura.service"
    applications = home / ".local/share/applications"
    autostart = home / ".config/autostart/codex-aura.desktop"
    wrapper = home / ".local/bin/codex-aura"
    for directory in [unit.parent, applications, autostart.parent, wrapper.parent]:
        directory.mkdir(parents=True, exist_ok=True)
    unit.write_text(f"""[Unit]
Description=Codex Aura ambient desktop screensaver
After=graphical-session-pre.target
PartOf=graphical-session.target

[Service]
Type=simple
ExecStart=/usr/bin/python3 {ROOT}/aura.py --daemon
WorkingDirectory={ROOT}
Environment=PYTHONUNBUFFERED=1
Restart=on-failure
RestartSec=3
TimeoutStopSec=15

[Install]
WantedBy=graphical-session.target
""")
    desktop = f"""[Desktop Entry]
Type=Application
Name=Codex Aura
Comment=Ambient animations and live Codex status
Exec=/usr/bin/python3 {ROOT}/aura.py --settings
Icon={ROOT}/web/icon.svg
Terminal=false
Categories=Utility;
StartupNotify=true
Actions=Preview;Pause;

[Desktop Action Preview]
Name=Preview screensaver
Exec=/usr/bin/python3 {ROOT}/aura.py --preview

[Desktop Action Pause]
Name=Pause automatic screensaver
Exec=/usr/bin/python3 {ROOT}/aura.py --pause
"""
    (applications / "codex-aura.desktop").write_text(desktop)
    autostart.write_text("""[Desktop Entry]
Type=Application
Name=Codex Aura Service
Exec=/usr/bin/systemctl --user start codex-aura.service
Terminal=false
X-KDE-autostart-after=panel
""")
    if not wrapper.exists():
        descriptor = os.open(wrapper, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o755)
        with os.fdopen(descriptor, "w") as file:
            file.write(f'#!/bin/sh\nexec /usr/bin/python3 "{ROOT}/aura.py" "$@"\n')
    elif "codex-aura/aura.py" not in wrapper.read_text():
        raise RuntimeError("A different codex-aura command already exists; it was left untouched.")
    if not config_path().exists():
        save(load())
    subprocess.run(["systemctl", "--user", "daemon-reload"], check=True)
    subprocess.run(["systemctl", "--user", "enable", "--now", "codex-aura.service"], check=True)
    print("Installed Codex Aura as your user service. Open it from the application menu.")
    return 0


def main(argv=None):
    parser = argparse.ArgumentParser(description="Codex Aura — ambient desktop animations and read-only VS Code status")
    for action in ["daemon", "settings", "preview", "show", "hide", "status", "pause", "resume", "quit", "reload", "install"]:
        parser.add_argument("--" + action, action="store_true")
    parser.add_argument("--set", nargs=2, metavar=("KEY", "JSON_VALUE"))
    parser.add_argument("--capture", type=Path, help="Capture a settings or saver preview, then exit (does not change settings).")
    parser.add_argument("--capture-mode", choices=["settings", "saver"], default="settings")
    parser.add_argument("--animation", help="Animation for an isolated capture.")
    args = parser.parse_args(argv)
    if os.getuid() == 0:
        print("Run Codex Aura as your desktop user, without sudo. No files were changed.", file=sys.stderr)
        return 1
    if args.install:
        return install()
    if args.capture:
        return capture(args)
    action = next((name for name in ["settings", "preview", "show", "hide", "status", "pause", "resume", "quit", "reload"] if getattr(args, name)), "daemon" if args.daemon else "settings")
    command = {"action": action}
    if args.set:
        try:
            command = {"action": "set", "key": args.set[0], "value": json.loads(args.set[1])}
        except ValueError:
            parser.error("The setting value must be valid JSON.")
    # Probe without constructing QCoreApplication: QApplication must be the first Qt application in GUI processes.
    from socket import socket, AF_UNIX, SOCK_STREAM
    probe = socket(AF_UNIX, SOCK_STREAM)
    probe.settimeout(0.25)
    connected = False
    try:
        probe.connect(str(runtime_paths()[0]))
        connected = True
    except OSError:
        pass
    finally:
        probe.close()
    if connected:
        if action == "daemon":
            command = {"action": "status"}
        response = request(command)
        if args.status or args.set or not response or not response.get("ok"):
            print(json.dumps(response, indent=2))
        return 0 if response and response.get("ok") else 1
    if command["action"] not in {"daemon", "settings", "preview", "show"}:
        if command["action"] in {"pause", "resume", "set"}:
            try:
                value = load()
                if command["action"] == "set":
                    value[command["key"]] = command["value"]
                else:
                    value["enabled"] = command["action"] == "resume"
                save(validate(value, {item["id"] for item in animations()}))
                print("Preferences saved. The service is not running.")
                return 0
            except (ValueError, OSError) as error:
                print(str(error), file=sys.stderr)
                return 1
        print(json.dumps({"ok": False, "error": "Codex Aura service is not running."}))
        return 1
    from PySide6.QtWidgets import QApplication
    app = QApplication(sys.argv[:1])
    app.setApplicationName("Codex Aura")
    app.setOrganizationName("CodexAura")
    app.setQuitOnLastWindowClosed(False)
    lock = QLockFile(str(runtime_paths()[1]))
    if not lock.tryLock(0):
        print("Codex Aura is already starting.", file=sys.stderr)
        return 1
    controller = Controller(app)
    controller.setup_server()
    if action == "settings":
        controller.open_settings()
    elif action in {"preview", "show"}:
        controller.show_saver(manual=True)
    for sig in [signal.SIGINT, signal.SIGTERM]:
        signal.signal(sig, lambda *_: app.quit())
    # A timer also gives Python a regular opportunity to handle Unix signals.
    return app.exec()


def capture(args):
    from PySide6.QtWidgets import QApplication
    app = QApplication(sys.argv[:1])
    controller = Controller(app, capture=True)
    if args.animation:
        controller.settings["animation"] = args.animation
    window = controller.make_window(args.capture_mode)
    window.resize(1280, 860 if args.capture_mode == "settings" else 800)
    window.show()
    result = {"code": 1}

    def snapshot():
        args.capture.parent.mkdir(parents=True, exist_ok=True)
        result["code"] = 0 if window.grab().save(str(args.capture)) else 1
        print(f"Captured {args.capture}")
        window.close()
        app.quit()

    window.view.loadFinished.connect(lambda ok: QTimer.singleShot(3500, snapshot) if ok else app.quit())
    QTimer.singleShot(15000, app.quit)
    code = app.exec()
    return result["code"] or code
