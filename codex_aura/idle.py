"""X11 idle queries do not grab input, reset timers, or inhibit the lock screen."""
from __future__ import annotations

import ctypes as c
import ctypes.util
import time


class XScreenSaverInfo(c.Structure):
    _fields_ = [("window", c.c_ulong), ("state", c.c_int), ("kind", c.c_int), ("since", c.c_ulong), ("idle", c.c_ulong), ("event_mask", c.c_ulong)]


class X11Idle:
    def __init__(self):
        self.display = None
        self.info = None
        self.error = ""
        try:
            self.x11 = c.CDLL(ctypes.util.find_library("X11"))
            self.xss = c.CDLL(ctypes.util.find_library("Xss"))
            self.x11.XOpenDisplay.argtypes = [c.c_char_p]
            self.x11.XOpenDisplay.restype = c.c_void_p
            self.x11.XDefaultRootWindow.argtypes = [c.c_void_p]
            self.x11.XDefaultRootWindow.restype = c.c_ulong
            self.x11.XCloseDisplay.argtypes = [c.c_void_p]
            self.x11.XFree.argtypes = [c.c_void_p]
            self.xss.XScreenSaverAllocInfo.restype = c.POINTER(XScreenSaverInfo)
            self.xss.XScreenSaverQueryExtension.argtypes = [c.c_void_p, c.POINTER(c.c_int), c.POINTER(c.c_int)]
            self.xss.XScreenSaverQueryInfo.argtypes = [c.c_void_p, c.c_ulong, c.POINTER(XScreenSaverInfo)]
            self.display = self.x11.XOpenDisplay(None)
            if not self.display:
                raise RuntimeError("Automatic idle detection requires an X11 desktop session.")
            event, error = c.c_int(), c.c_int()
            if not self.xss.XScreenSaverQueryExtension(self.display, c.byref(event), c.byref(error)):
                raise RuntimeError("The X11 idle extension is unavailable.")
            self.root = self.x11.XDefaultRootWindow(self.display)
            self.info = self.xss.XScreenSaverAllocInfo()
            if not self.info:
                raise RuntimeError("Could not allocate the idle query.")
        except Exception as error:
            self.error = str(error)
            self.close()

    def seconds(self) -> float | None:
        if not self.display or not self.info:
            return None
        if not self.xss.XScreenSaverQueryInfo(self.display, self.root, self.info):
            return None
        return self.info.contents.idle / 1000.0

    def close(self):
        if self.info:
            self.x11.XFree(self.info)
            self.info = None
        if self.display:
            self.x11.XCloseDisplay(self.display)
            self.display = None


class IdlePolicy:
    def __init__(self, now: float | None = None):
        self.reset_at = time.monotonic() if now is None else now

    def reset(self, now: float | None = None):
        self.reset_at = time.monotonic() if now is None else now

    def should_show(self, idle: float | None, settings: dict, *, now: float, locked: bool = False, settings_open: bool = False, running: bool = False) -> bool:
        if idle is None or locked or settings_open or not settings["enabled"]:
            return False
        if settings["only_when_running"] and not running:
            return False
        return min(idle, max(0, now - self.reset_at)) >= settings["idle_minutes"] * 60
