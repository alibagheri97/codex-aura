"""Real Qt/WebEngine checks. Uses isolated preferences and never writes Codex state."""
import hashlib
import json
import os
from pathlib import Path
import sys
import tempfile
import time

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from PySide6.QtCore import QEventLoop, QPoint, QTimer, Qt
from PySide6.QtGui import QCursor
from PySide6.QtTest import QTest
from PySide6.QtWidgets import QApplication
from codex_aura.app import Controller
from codex_aura.config import animations, config_path, load


def evaluate(page, expression):
    loop = QEventLoop()
    result = []
    def done(value):
        result.append(value)
        loop.quit()
    page.runJavaScript(expression, done)
    timer = QTimer()
    timer.setSingleShot(True)
    timer.timeout.connect(loop.quit)
    timer.start(5000)
    loop.exec()
    timer.stop()
    if not result:
        raise AssertionError("JavaScript evaluation timed out")
    return result[0]


def wait_ms(milliseconds):
    loop = QEventLoop()
    QTimer.singleShot(milliseconds, loop.quit)
    loop.exec()


def wait_for(condition, message, seconds=10):
    end = time.monotonic() + seconds
    while time.monotonic() < end:
        if condition():
            return
        wait_ms(100)
    raise AssertionError(message)


def main():
    with tempfile.TemporaryDirectory(prefix="aura-gui-test-") as folder:
        os.environ["XDG_CONFIG_HOME"] = folder
        app = QApplication([])
        app.setQuitOnLastWindowClosed(False)
        controller = Controller(app)
        controller.timer.stop()
        class Checks(list):
            def append(self, name):
                super().append(name)
                print("PASS", name, flush=True)
        checks = Checks()
        try:
            controller.open_settings()
            page = controller.window.page
            wait_for(lambda: evaluate(page, "Boolean(window.AuraUI && AuraUI.ready)"), "Desktop bridge did not initialize")
            checks.append("settings_bridge")
            wait_for(lambda: controller.status.get("connected") is True, "The running VS Code extension was not detected")
            checks.append("live_extension_status")
            installed = animations()
            for collection in ["classic", "ambient", "all"]:
                expected = len(installed) if collection == "all" else sum(entry["collection"] == collection for entry in installed)
                evaluate(page, f"document.querySelector('.collection-filters [data-collection=\"{collection}\"]').click()")
                count = evaluate(page, "document.querySelectorAll('.animation-card').length")
                assert count == expected, (collection, count, expected)
            checks.append("collection_filters")
            stale = json.dumps(controller.payload())
            evaluate(page, "document.querySelector('[data-id=\"aurora\"]').click();AuraUI.apply(" + json.dumps(stale) + ")")
            wait_for(lambda: controller.settings["animation"] == "aurora", "A status refresh discarded an unsaved animation choice")
            checks.append("preference_status_race")
            for ident in [entry["id"] for entry in installed]:
                controller.window.raise_()
                controller.window.activateWindow()
                evaluate(page, f"document.querySelector('[data-id=\"{ident}\"]').click()")
                wait_for(lambda: controller.settings["animation"] == ident, "Animation choice did not save")
                wait_ms(500)
                state = json.loads(evaluate(page, "JSON.stringify(AuraUI.snapshot())"))
                assert state["animation"] == ident and not state["errors"], state
                before = evaluate(page, "document.getElementById('scene').toDataURL()")
                wait_ms(250)
                after = evaluate(page, "document.getElementById('scene').toDataURL()")
                assert hashlib.sha256(before.encode()).digest() != hashlib.sha256(after.encode()).digest(), f"{ident} did not animate: " + evaluate(page, "JSON.stringify(AuraUI.snapshot())")
                checks.append("animation_" + ident)
            evaluate(page, "document.getElementById('idle_minutes').value=7;document.getElementById('idle_minutes').dispatchEvent(new Event('change'))")
            wait_for(lambda: controller.settings["idle_minutes"] == 7, "Idle setting did not apply")
            assert load()["idle_minutes"] == 7
            checks.append("preferences_saved")
            # Capture the complete new collection without changing production preferences.
            controller.window.resize(1400, 1100)
            evaluate(page, "document.querySelector('.collection-filters [data-collection=\"classic\"]').click()")
            evaluate(page, "document.querySelector('[data-id=\"pipes\"]').click()")
            wait_ms(1800)
            controller.window.grab().save(str(Path(__file__).resolve().parent.parent / "docs/classic-collection-preview.png"))
            evaluate(page, "document.querySelector('.collection-filters [data-collection=\"all\"]').click()")
            controller.window.close()
            wait_ms(100)
            assert not controller.window.isVisible()
            controller.show_saver(manual=True)
            wait_for(lambda: bool(controller.overlays), "Fullscreen preview did not open")
            view = controller.overlays[0].view
            wait_ms(1000)
            QTest.keyClick(view, Qt.Key.Key_Escape)
            wait_for(lambda: not controller.overlays, "Keyboard did not dismiss the screensaver")
            checks.append("keyboard_dismissal")
            controller.show_saver(manual=True)
            wait_ms(900)
            cursor = QCursor.pos()
            QCursor.setPos(cursor + QPoint(20, 0))
            controller.tick()
            assert not controller.overlays, "Mouse movement did not dismiss the screensaver"
            QCursor.setPos(cursor)
            checks.append("mouse_dismissal")
            controller.locked = True
            controller.last_lock_check = time.monotonic()
            controller.show_saver(manual=True)
            assert not controller.overlays, "Screensaver opened over the lock screen"
            checks.append("lock_screen_respected")
            controller.locked = False
            controller.last_lock_check = time.monotonic()
            query = controller.idle.seconds
            controller.idle.seconds = lambda: 300
            controller.settings.update(enabled=True, idle_minutes=.05, only_when_running=False)
            controller.policy.reset(time.monotonic() - 5)
            controller.tick()
            assert controller.overlays, "Idle threshold did not activate the screensaver"
            controller.shown_at -= 1
            controller.idle.seconds = lambda: 0
            controller.tick()
            assert not controller.overlays, "Global activity did not dismiss the screensaver"
            controller.idle.seconds = query
            checks.append("idle_activation_and_activity")
            assert json.loads(evaluate(page, "JSON.stringify(AuraUI.snapshot())"))["errors"] == 0
            result = {"ok": True, "checks": checks, "preference_isolation": str(config_path()).startswith(folder)}
            print(json.dumps(result, indent=2))
            return 0
        finally:
            controller.cleanup()
            app.processEvents()


if __name__ == "__main__":
    raise SystemExit(main())
