import logging
import os
import shutil
import socket
import subprocess
import sys
import threading
import time
import urllib.request
import webbrowser

ROOT = os.path.dirname(os.path.abspath(__file__))
if ROOT not in sys.path:
    sys.path.insert(0, ROOT)

# Keep ALL runtime data, cache, logs, and temp files strictly inside project dir (D:\)
LOG_DIR = os.path.join(ROOT, "user_data")
os.makedirs(LOG_DIR, exist_ok=True)
if sys.stdout is None or sys.stderr is None:
    _log_fp = open(os.path.join(LOG_DIR, "app.log"), "a", encoding="utf-8", buffering=1)
    if sys.stdout is None:
        sys.stdout = _log_fp
    if sys.stderr is None:
        sys.stderr = _log_fp

# Preserve outbound proxy for optional Gemini API calls
_saved_proxy = (
    os.environ.get("HTTPS_PROXY")
    or os.environ.get("https_proxy")
    or os.environ.get("HTTP_PROXY")
    or os.environ.get("http_proxy")
    or os.environ.get("ALL_PROXY")
    or os.environ.get("all_proxy")
)
if _saved_proxy:
    os.environ["HOT100_OUTBOUND_PROXY"] = _saved_proxy

from werkzeug.serving import make_server
from backend.server import BACKEND_SIG, create_app


def _check_running_server(port: int):
    """Return ('match' | 'stale' | 'none') for port."""
    import json
    try:
        req = urllib.request.Request(f"http://127.0.0.1:{port}/api/heartbeat", method="POST")
        opener = urllib.request.build_opener(urllib.request.ProxyHandler({}))
        with opener.open(req, timeout=0.4) as r:
            if r.status != 200:
                return "none"
            data = json.loads(r.read().decode("utf-8", errors="ignore") or "{}")
            return "match" if data.get("sig") == BACKEND_SIG else "stale"
    except Exception:
        return "none"


def _shutdown_stale_server(port: int):
    try:
        req = urllib.request.Request(f"http://127.0.0.1:{port}/api/shutdown", method="POST")
        opener = urllib.request.build_opener(urllib.request.ProxyHandler({}))
        opener.open(req, timeout=0.5).read()
    except Exception:
        pass
    # Wait briefly for port release
    for _ in range(15):
        with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
            try:
                s.bind(("127.0.0.1", port))
                return
            except OSError:
                time.sleep(0.1)


def find_free_port(preferred=5179) -> int:
    # bind() checks availability in <0.2ms on Windows (zero 2s TCP SYN stall)
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        try:
            s.bind(("127.0.0.1", preferred))
            return preferred
        except OSError:
            pass
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        s.bind(("127.0.0.1", 0))
        return s.getsockname()[1]


def start_server_fast(port: int):
    logging.getLogger("werkzeug").setLevel(logging.ERROR)
    flask_app = create_app()
    srv = make_server("127.0.0.1", port, flask_app, threaded=True)
    t = threading.Thread(target=srv.serve_forever, daemon=True)
    t.start()
    return srv, flask_app


def find_chromium_app_host():
    candidates = [
        r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe",
        r"C:\Program Files\Microsoft\Edge\Application\msedge.exe",
        r"C:\Program Files\Google\Chrome\Application\chrome.exe",
        r"C:\Program Files (x86)\Google\Chrome\Application\chrome.exe",
        shutil.which("msedge"),
        shutil.which("chrome"),
    ]
    for path in candidates:
        if path and os.path.isfile(path):
            return path
    return None


def _get_centered_window_rect():
    """Return adaptive centered (x, y, w, h) matching the primary desktop work area."""
    w, h, x, y = 1520, 920, 180, 70
    if os.name == "nt":
        try:
            import ctypes
            from ctypes import wintypes
            rect = wintypes.RECT()
            if ctypes.windll.user32.SystemParametersInfoW(48, 0, ctypes.byref(rect), 0):
                work_w = rect.right - rect.left
                work_h = rect.bottom - rect.top
                w = max(1200, min(1820, int(work_w * 0.76)))
                h = max(760, min(1120, int(work_h * 0.84)))
                x = rect.left + max(0, (work_w - w) // 2)
                y = rect.top + max(0, (work_h - h) // 2)
        except Exception:
            pass
    return x, y, w, h


def _apply_centered_placement_to_profile(profile_dir: str, x: int, y: int, w: int, h: int):
    """Ensure Edge/Chrome opens centered instead of reusing a stale corner placement."""
    import json
    pref_path = os.path.join(profile_dir, "Default", "Preferences")
    if not os.path.isfile(pref_path):
        return
    try:
        with open(pref_path, "r", encoding="utf-8") as f:
            data = json.load(f)
        placement = {
            "bottom": y + h,
            "left": x,
            "maximized": False,
            "right": x + w,
            "top": y,
            "work_area_bottom": y + h + 100,
            "work_area_left": 0,
            "work_area_right": x + w + 100,
            "work_area_top": 0,
        }
        data.setdefault("browser", {})["window_placement"] = placement
        # Also update app-specific placement entries if present
        if isinstance(data.get("browser", {}).get("app_window_placement"), dict):
            for k in list(data["browser"]["app_window_placement"].keys()):
                data["browser"]["app_window_placement"][k] = dict(placement)
        with open(pref_path, "w", encoding="utf-8") as f:
            json.dump(data, f)
    except Exception:
        pass


def launch_native_app_window(url: str, srv, flask_app):
    exe = find_chromium_app_host()
    if not exe:
        webbrowser.open(url)
        if srv:
            try:
                while True:
                    time.sleep(1)
            except KeyboardInterrupt:
                srv.shutdown()
        return

    profile_dir = os.path.join(LOG_DIR, "app_profile")
    os.makedirs(profile_dir, exist_ok=True)
    wx, wy, ww, wh = _get_centered_window_rect()
    _apply_centered_placement_to_profile(profile_dir, wx, wy, ww, wh)

    # Lean memory flags: disable Edge sidebar, Discover, sync, extensions, background persistence
    cmd = [
        exe,
        f"--app={url}",
        f"--user-data-dir={profile_dir}",
        f"--window-size={ww},{wh}",
        f"--window-position={wx},{wy}",
        "--new-window",
        "--no-first-run",
        "--no-default-browser-check",
        "--disable-background-mode",
        "--disable-background-networking",
        "--disable-sync",
        "--disable-component-update",
        "--disable-extensions",
        "--disable-background-timer-throttling",
        "--disable-renderer-backgrounding",
        "--disable-features=msEdgeWelcomePage,msEdgeSidebarV2,EdgeCollections,msEdgeDiscover,Translate,msEdgeSleepingTabs,msEdgeEfficiencyMode,msEdgeSuperDragDropSupported,msEdgeSuperDragDropSupportedChina,msEdgeSuperDragDefaultEnabledChina",
        "--proxy-bypass-list=127.0.0.1;localhost;<local>",
    ]
    proc = subprocess.Popen(cmd)
    if srv is None:
        # Reused existing server instance; no need to keep this second helper process alive
        return

    try:
        # Keep backend alive unconditionally while the launched Edge window process is alive!
        # Only exit after the Edge window closes AND all SSE clients have been gone >5s.
        flask_app.config["LAST_HEARTBEAT"] = time.time()
        start_t = time.time()
        while True:
            time.sleep(0.5)
            if flask_app.config.get("SHUTDOWN_REQUESTED"):
                break
            if proc.poll() is None:
                continue
            if flask_app.config.get("ACTIVE_CLIENTS", 0) > 0:
                continue
            if time.time() - flask_app.config.get("LAST_HEARTBEAT", start_t) < 5.0:
                continue
            break
    finally:
        os._exit(0)


def _is_pid_alive(pid: int) -> bool:
    if pid <= 0:
        return False
    if os.name == "nt":
        try:
            import ctypes
            SYNCHRONIZE = 0x00100000
            WAIT_TIMEOUT = 0x00000102
            h = ctypes.windll.kernel32.OpenProcess(SYNCHRONIZE, False, int(pid))
            if not h:
                return False
            try:
                return ctypes.windll.kernel32.WaitForSingleObject(h, 0) == WAIT_TIMEOUT
            finally:
                ctypes.windll.kernel32.CloseHandle(h)
        except Exception:
            return False
    try:
        os.kill(pid, 0)
        return True
    except OSError:
        return False


def main():
    # Single-instance check: reuse ONLY if running backend matches latest code; if stale, replace it!
    if "--server-only" not in sys.argv:
        state = _check_running_server(5179)
        if state == "match":
            url = "http://127.0.0.1:5179"
            if "--browser" in sys.argv:
                webbrowser.open(url)
            else:
                launch_native_app_window(url, None, None)
            return
        elif state == "stale":
            _shutdown_stale_server(5179)

    port = find_free_port(5179)
    srv, flask_app = start_server_fast(port)
    url = f"http://127.0.0.1:{port}"

    if "--server-only" in sys.argv:
        print(f"HOT100 ACM Studio Server running at {url}", flush=True)
        try:
            while True:
                time.sleep(1)
        except KeyboardInterrupt:
            srv.shutdown()
        return

    if "--browser" in sys.argv:
        print(f"HOT100 ACM Studio 已运行在 {url}", flush=True)
        webbrowser.open(url)
        try:
            while True:
                time.sleep(1)
        except KeyboardInterrupt:
            srv.shutdown()
        return

    if "--attach-edge" in sys.argv:
        # Hot-attach backend to an already-running HOT100 Edge app window without losing open tabs
        watch_pid = 0
        for arg in sys.argv:
            if arg.startswith("--watch-pid="):
                try:
                    watch_pid = int(arg.split("=", 1)[1])
                except ValueError:
                    watch_pid = 0
        flask_app.config["LAST_HEARTBEAT"] = time.time()
        try:
            while True:
                time.sleep(1.0)
                if flask_app.config.get("SHUTDOWN_REQUESTED"):
                    break
                if watch_pid > 0 and _is_pid_alive(watch_pid):
                    continue
                if flask_app.config.get("ACTIVE_CLIENTS", 0) > 0:
                    continue
                if time.time() - flask_app.config.get("LAST_HEARTBEAT", 0) < 15.0:
                    continue
                break
        finally:
            os._exit(0)

    launch_native_app_window(url, srv, flask_app)


if __name__ == "__main__":
    main()
