"""Read-only VS Code session observer. Never opens a Codex database or credential file."""
from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime
import json
import os
from pathlib import Path
import time

LIFECYCLE = {"task_started", "task_complete", "turn_aborted", "turn_started", "turn_completed", "error"}


def timestamp(value: str | None) -> float:
    try:
        return datetime.fromisoformat(value.replace("Z", "+00:00")).timestamp() if value else 0
    except (ValueError, AttributeError):
        return 0


@dataclass
class Session:
    path: Path
    project: str = "Workspace"
    source: str = ""
    session_id: str = ""
    state: str = "ready"
    phase: str = "Ready for your next idea"
    event_at: float = 0
    started_at: float = 0
    offset: int = 0
    inode: int = 0
    pending: bytes = b""
    pending_call: str = ""
    modified: float = 0
    turn_id: str = ""

    def read(self):
        stat = self.path.stat()
        if stat.st_ino != self.inode or stat.st_size < self.offset:
            self.offset = 0
            self.pending = b""
            self.source = ""
            self.state = "ready"
            self.pending_call = ""
            self.turn_id = ""
            self.event_at = 0
            self.started_at = 0
            self.inode = stat.st_ino
        self.modified = stat.st_mtime
        with self.path.open("rb") as file:
            file.seek(self.offset)
            while True:
                raw = file.readline(1024 * 1024)
                if not raw:
                    break
                self.offset = file.tell()
                if not raw.endswith(b"\n"):
                    self.pending += raw
                    if len(self.pending) > 2 * 1024 * 1024:
                        # Oversized content is never relevant to lifecycle state.
                        while raw and not raw.endswith(b"\n"):
                            raw = file.readline(1024 * 1024)
                        self.offset = file.tell()
                        self.pending = b""
                    continue
                raw = self.pending + raw
                self.pending = b""
                if len(raw) > 2 * 1024 * 1024:
                    continue
                if b'"session_meta"' in raw[:200]:
                    try:
                        data = json.loads(raw).get("payload", {})
                        source = data.get("source")
                        # Ignore CLI and spawned agents. Observe only IDE root conversations.
                        self.source = "vscode" if source == "vscode" else "other"
                        self.session_id = str(data.get("id", self.path.stem))
                        self.project = Path(str(data.get("cwd", "Workspace"))).name or "Workspace"
                    except (ValueError, TypeError):
                        pass
                    if self.source != "vscode":
                        return
                elif self.source == "vscode" and (b'"event_msg"' in raw[:180] or b'"response_item"' in raw[:180]):
                    try:
                        self.apply(json.loads(raw))
                    except (ValueError, TypeError, AttributeError):
                        continue

    def apply(self, record: dict):
        payload = record.get("payload", {})
        kind = payload.get("type")
        when = timestamp(record.get("timestamp"))
        if record.get("type") == "event_msg":
            if kind in {"task_started", "turn_started"}:
                self.state, self.phase = "running", "Thinking and building"
                self.started_at = timestamp(payload.get("started_at")) or when
                self.turn_id = str(payload.get("turn_id", ""))
                self.pending_call = ""
            elif kind in {"task_complete", "turn_completed"}:
                incoming = str(payload.get("turn_id", ""))
                if self.turn_id and incoming and incoming != self.turn_id:
                    return
                self.state, self.phase = "done", "Turn completed"
                self.pending_call = ""
            elif kind == "turn_aborted":
                self.state, self.phase = "paused", "Turn interrupted"
                self.pending_call = ""
            elif kind == "error":
                self.state, self.phase = "error", "Codex reported an error"
            else:
                return
            self.event_at = when
        elif record.get("type") == "response_item" and self.state in {"running", "waiting"}:
            if kind in {"function_call", "custom_tool_call"}:
                name = str(payload.get("name", ""))
                arguments = str(payload.get("arguments", payload.get("input", "")))
                if name.endswith("request_user_input") or '"require_escalated"' in arguments:
                    self.state, self.phase = "waiting", "Waiting for your input"
                    self.pending_call = str(payload.get("call_id", ""))
                elif not self.pending_call:
                    self.phase = "Using tools"
            elif kind in {"function_call_output", "custom_tool_call_output"}:
                if self.pending_call and payload.get("call_id") == self.pending_call:
                    self.state, self.phase = "running", "Thinking and building"
                    self.pending_call = ""

    def public(self, now: float) -> dict:
        state, phase = self.state, self.phase
        if state in {"running", "waiting"} and now - self.modified > 900:
            state, phase = "unknown", "No recent events; status uncertain"
        return {"id": self.session_id, "project": self.project, "state": state, "phase": phase, "event_at": self.event_at, "started_at": self.started_at, "modified": self.modified}


def extension_running(uid: int | None = None, proc: Path = Path("/proc")) -> bool:
    uid = os.getuid() if uid is None else uid
    for entry in proc.iterdir():
        if not entry.name.isdigit():
            continue
        try:
            if entry.stat().st_uid != uid or (entry / "comm").read_text().strip() != "codex":
                continue
            args = (entry / "cmdline").read_bytes().split(b"\0")
            if b"app-server" in args and b"/.vscode/extensions/openai.chatgpt-" in args[0]:
                return True
        except (OSError, IndexError):
            continue
    return False


class CodexMonitor:
    def __init__(self, sessions: Path | None = None, connected=None):
        self.root = sessions or Path.home() / ".codex/sessions"
        self.sessions: dict[Path, Session] = {}
        self.last_scan = 0.0
        self.check_connected = connected or extension_running
        self.unreadable = 0

    def scan(self, now: float):
        paths = []
        self.unreadable = 0
        try:
            for year in self.root.iterdir():
                if not year.is_dir() or not year.name.isdigit():
                    continue
                for month in year.iterdir():
                    if not month.is_dir():
                        continue
                    for day in month.iterdir():
                        if not day.is_dir():
                            continue
                        for path in day.glob("*.jsonl"):
                            try:
                                mtime = path.stat().st_mtime
                                if now - mtime < 7 * 86400:
                                    paths.append((mtime, path))
                            except OSError:
                                self.unreadable += 1
        except FileNotFoundError:
            pass
        except PermissionError:
            self.unreadable += 1
        selected = [path for _, path in sorted(paths, reverse=True)[:64]]
        self.sessions = {path: self.sessions.get(path, Session(path)) for path in selected}
        self.last_scan = now

    def snapshot(self, now: float | None = None) -> dict:
        now = time.time() if now is None else now
        if now - self.last_scan >= 6:
            self.scan(now)
        connected = self.check_connected()
        items = []
        read_errors = 0
        for session in self.sessions.values():
            if session.source == "other":
                continue
            try:
                session.read()
                if session.source == "vscode":
                    items.append(session.public(now))
            except OSError:
                read_errors += 1
        items.sort(key=lambda entry: entry["modified"], reverse=True)
        unique = {}
        for item in items:
            unique.setdefault(item["id"], item)
        items = list(unique.values())
        active = [entry for entry in items if entry["state"] == "running"]
        waiting = [entry for entry in items if entry["state"] == "waiting"]
        if not connected:
            state, label, detail = "offline", "Codex is resting", "VS Code extension is not running"
        elif active:
            state, label, detail = "running", "Good things are taking shape.", f"{len(active)} active conversation" + ("s" if len(active) != 1 else "")
        elif waiting:
            state, label, detail = "waiting", "A little input, please.", "Codex is waiting for you"
        elif items and now - items[0]["modified"] < 86400:
            state = items[0]["state"]
            label = {"done": "All done. Nicely done.", "paused": "A moment to pause.", "unknown": "A quiet moment.", "error": "Something needs a look."}.get(state, "Ready for your next idea.")
            detail = items[0]["phase"]
        else:
            state, label, detail = "ready", "Ready for your next idea.", "VS Code extension is running"
        errors = self.unreadable + read_errors
        return {"state": state, "label": label, "detail": detail, "connected": connected, "active_count": len(active), "waiting_count": len(waiting), "sessions": items[:8] if connected else [], "observed_at": now, "warning": "Some session logs could not be read. File permissions were left unchanged." if errors else "", "source": "Read-only local VS Code session events"}
