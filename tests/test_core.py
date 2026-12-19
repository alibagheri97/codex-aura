import json
import os
from pathlib import Path
import tempfile
import time
import unittest

from codex_aura.config import DEFAULTS, animations, load, save, validate
from codex_aura.idle import IdlePolicy
from codex_aura.status import CodexMonitor, Session, extension_running


class SettingsTests(unittest.TestCase):
    def test_atomic_roundtrip_and_invalid_settings(self):
        with tempfile.TemporaryDirectory() as folder:
            path = Path(folder) / "settings.json"
            self.assertEqual(load(path), DEFAULTS)
            changed = dict(DEFAULTS, enabled=False, idle_minutes=10, fps=60)
            save(changed, path)
            self.assertEqual(load(path), changed)
            for bad in [{"enabled": "yes"}, {"speed": float("nan")}, {"idle_minutes": 0}, {"fps": 24.5}, {"animation": "../bad"}, {"mystery": True}]:
                with self.assertRaises(ValueError):
                    save(bad, path)
            self.assertEqual(load(path), changed)

    def test_classic_collection_is_discoverable_and_selectable(self):
        installed = {entry["id"]: entry for entry in animations()}
        classics = {"pipes", "maze", "mystify", "beziers", "flower-box", "flying-windows", "flying-objects", "classic-starfield", "text-3d"}
        for ident in classics:
            self.assertIn(ident, installed)
            self.assertEqual(installed[ident]["collection"], "classic")
            self.assertEqual(validate({"animation": ident}, set(installed))["animation"], ident)
        self.assertEqual(installed["ribbons"]["collection"], "ambient")

    def test_plugin_discovery_and_path_boundaries(self):
        with tempfile.TemporaryDirectory() as folder:
            root = Path(folder)
            good = root / "custom"
            good.mkdir()
            (good / "scene.js").write_text("// test")
            (good / "manifest.json").write_text(json.dumps({"id": "custom", "name": "Custom"}))
            bad = root / "bad"
            bad.mkdir()
            (bad / "manifest.json").write_text(json.dumps({"id": "escape", "script": "../custom/scene.js"}))
            found = {entry["id"] for entry in animations(root)}
            self.assertIn("custom", found)
            self.assertNotIn("escape", found)
            self.assertTrue({"ribbons", "aurora", "bubbles", "starfield"}.issubset(found))


class IdleTests(unittest.TestCase):
    def test_global_activity_optional_activation_and_lock(self):
        policy = IdlePolicy(now=0)
        settings = dict(DEFAULTS)
        self.assertFalse(policy.should_show(299, settings, now=400))
        self.assertTrue(policy.should_show(301, settings, now=400))
        self.assertFalse(policy.should_show(301, settings, now=400, locked=True))
        self.assertFalse(policy.should_show(301, settings, now=400, settings_open=True))
        self.assertFalse(policy.should_show(None, settings, now=400))
        self.assertFalse(policy.should_show(301, dict(settings, enabled=False), now=400))
        self.assertFalse(policy.should_show(301, dict(settings, only_when_running=True), now=400))
        self.assertTrue(policy.should_show(301, dict(settings, only_when_running=True), now=400, running=True))
        policy.reset(now=400)
        self.assertFalse(policy.should_show(1000, settings, now=401))
        self.assertTrue(policy.should_show(1000, settings, now=701))


class StatusTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.root = Path(self.temp.name)
        self.directory = self.root / "2026/10/21"
        self.directory.mkdir(parents=True)
        self.when = "2026-10-20T21:00:00Z"

    def tearDown(self):
        self.temp.cleanup()

    def event(self, kind, **payload):
        return {"type": "event_msg", "timestamp": self.when, "payload": {"type": kind, **payload}}

    def create(self, name="session", source="vscode", events=None):
        path = self.directory / (name + ".jsonl")
        metadata = {"type": "session_meta", "payload": {"id": name, "source": source, "originator": "codex_vscode", "cwd": "/work/Example"}}
        path.write_text("\n".join(json.dumps(x) for x in [metadata, *(events or [])]) + "\n")
        return path

    def append(self, path, event):
        with path.open("a") as file:
            file.write(json.dumps(event) + "\n")

    def test_start_complete_interrupt_and_turn_identity(self):
        path = self.create(events=[self.event("task_started", turn_id="a")])
        state = Session(path)
        state.read()
        self.assertEqual(state.state, "running")
        self.append(path, self.event("task_complete", turn_id="unrelated"))
        state.read()
        self.assertEqual(state.state, "running")
        self.append(path, self.event("task_complete", turn_id="a"))
        state.read()
        self.assertEqual(state.state, "done")
        self.append(path, self.event("task_started", turn_id="b"))
        self.append(path, self.event("turn_aborted"))
        state.read()
        self.assertEqual(state.state, "paused")

    def test_partial_record_and_truncated_file_recovery(self):
        path = self.create(events=[self.event("task_started")])
        state = Session(path)
        state.read()
        encoded = json.dumps(self.event("task_complete")).encode() + b"\n"
        with path.open("ab") as file:
            file.write(encoded[:20])
        state.read()
        self.assertEqual(state.state, "running")
        with path.open("ab") as file:
            file.write(encoded[20:])
        state.read()
        self.assertEqual(state.state, "done")
        path.write_text(json.dumps({"type": "session_meta", "payload": {"id": "new", "source": "vscode", "cwd": "/work/New"}}) + "\n")
        state.read()
        self.assertEqual(state.state, "ready")
        self.assertEqual(state.project, "New")

    def test_waiting_is_cleared_by_matching_tool_result(self):
        path = self.create(events=[self.event("task_started")])
        state = Session(path)
        state.read()
        self.append(path, {"type": "response_item", "payload": {"type": "function_call", "name": "functions.request_user_input", "call_id": "question"}})
        state.read()
        self.assertEqual(state.state, "waiting")
        self.append(path, {"type": "response_item", "payload": {"type": "function_call_output", "call_id": "unrelated"}})
        state.read()
        self.assertEqual(state.state, "waiting")
        self.append(path, {"type": "response_item", "payload": {"type": "function_call_output", "call_id": "question"}})
        state.read()
        self.assertEqual(state.state, "running")

    def test_monitor_filters_cli_agents_and_never_writes_logs(self):
        path = self.create(events=[self.event("task_started")])
        self.create("cli", "cli", [self.event("task_started")])
        self.create("agent", {"subagent": {"thread_spawn": {}}}, [self.event("task_started")])
        before = path.stat()
        content = path.read_bytes()
        monitor = CodexMonitor(self.root, connected=lambda: True)
        snapshot = monitor.snapshot()
        self.assertEqual(snapshot["state"], "running")
        self.assertEqual(snapshot["active_count"], 1)
        self.assertEqual(len(snapshot["sessions"]), 1)
        after = path.stat()
        self.assertEqual((before.st_uid, before.st_gid, before.st_mode, before.st_mtime_ns), (after.st_uid, after.st_gid, after.st_mode, after.st_mtime_ns))
        self.assertEqual(path.read_bytes(), content)
        monitor.check_connected = lambda: False
        self.assertEqual(monitor.snapshot()["state"], "offline")
        self.assertEqual(monitor.snapshot()["sessions"], [])

    def test_stale_running_is_uncertain_and_not_falsely_done(self):
        path = self.create(events=[self.event("task_started")])
        state = Session(path)
        state.read()
        self.assertEqual(state.public(time.time() + 1000)["state"], "unknown")

    def test_missing_sessions_is_ready(self):
        monitor = CodexMonitor(self.root / "missing", connected=lambda: True)
        self.assertEqual(monitor.snapshot()["state"], "ready")

    def test_extension_process_must_belong_to_user(self):
        with tempfile.TemporaryDirectory() as folder:
            proc = Path(folder)
            entry = proc / "123"
            entry.mkdir()
            (entry / "comm").write_text("codex\n")
            (entry / "cmdline").write_bytes(b"/home/example/.vscode/extensions/openai.chatgpt-1/bin/codex\0app-server\0")
            self.assertTrue(extension_running(os.getuid(), proc))
            self.assertFalse(extension_running(os.getuid() + 1, proc))


if __name__ == "__main__":
    unittest.main()
