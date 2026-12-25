import os
import shutil
import struct
import subprocess
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
BUILD_DIR = os.path.join(ROOT, "user_data", "exe_build")
OUT_EXE = os.path.join(ROOT, "HOT100_ACM_Studio.exe")


def _make_pure_python_ico(ico_path: str):
    """Zero-dependency fallback PNG-in-ICO generator (no PyQt6/Pillow needed)."""
    import zlib

    def make_png(sz: int) -> bytes:
        # Crisp #2563EB rounded badge with subtle border
        r_rad = max(2, int(sz * 0.22))
        margin = max(1, int(sz * 0.06))
        rows = []
        for y in range(sz):
            row = bytearray([0])
            for x in range(sz):
                dx = max(margin + r_rad - x, 0, x - (sz - 1 - margin - r_rad))
                dy = max(margin + r_rad - y, 0, y - (sz - 1 - margin - r_rad))
                inside = (x >= margin and x < sz - margin and y >= margin and y < sz - margin and (dx * dx + dy * dy <= r_rad * r_rad))
                if inside:
                    row.extend((37, 99, 235, 255))
                else:
                    row.extend((0, 0, 0, 0))
            rows.append(bytes(row))
        raw = b"".join(rows)

        def chunk(tag: bytes, data: bytes) -> bytes:
            return struct.pack(">I", len(data)) + tag + data + struct.pack(">I", zlib.crc32(tag + data) & 0xFFFFFFFF)

        ihdr = struct.pack(">IIBBBBB", sz, sz, 8, 6, 0, 0, 0)
        return b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", ihdr) + chunk(b"IDAT", zlib.compress(raw, 9)) + chunk(b"IEND", b"")

    sizes = [16, 32, 48, 64]
    blobs = [(s, make_png(s)) for s in sizes]
    header = struct.pack("<HHH", 0, 1, len(blobs))
    offset = 6 + 16 * len(blobs)
    entries, payload = b"", b""
    for sz, b in blobs:
        entries += struct.pack("<BBBBHHII", sz, sz, 0, 0, 1, 32, len(b), offset)
        offset += len(b)
        payload += b
    with open(ico_path, "wb") as f:
        f.write(header + entries + payload)


def generate_icon(ico_path: str):
    """Generate a crisp multi-size Windows .ico (blue rounded badge with white 'AC')."""
    try:
        from PyQt6.QtCore import Qt, QBuffer, QIODevice
        from PyQt6.QtGui import QColor, QFont, QImage, QPainter, QLinearGradient
        from PyQt6.QtWidgets import QApplication
    except ImportError:
        _make_pure_python_ico(ico_path)
        return

    app = QApplication.instance() or QApplication(sys.argv)
    sizes = [16, 32, 48, 64, 128, 256]
    png_blobs = []

    for sz in sizes:
        img = QImage(sz, sz, QImage.Format.Format_ARGB32)
        img.fill(Qt.GlobalColor.transparent)
        p = QPainter(img)
        p.setRenderHint(QPainter.RenderHint.Antialiasing)
        p.setRenderHint(QPainter.RenderHint.TextAntialiasing)

        margin = max(1, round(sz * 0.06))
        radius = max(3, round(sz * 0.22))
        grad = QLinearGradient(0, 0, sz, sz)
        grad.setColorAt(0.0, QColor("#2563eb"))
        grad.setColorAt(1.0, QColor("#1d4ed8"))
        p.setBrush(grad)
        p.setPen(Qt.PenStyle.NoPen)
        p.drawRoundedRect(margin, margin, sz - 2 * margin, sz - 2 * margin, radius, radius)

        p.setPen(QColor("#ffffff"))
        font = QFont("Segoe UI", max(6, round(sz * 0.34)), QFont.Weight.ExtraBold)
        p.setFont(font)
        p.drawText(img.rect(), Qt.AlignmentFlag.AlignCenter, "AC")
        p.end()

        buf = QBuffer()
        buf.open(QIODevice.OpenModeFlag.WriteOnly)
        img.save(buf, "PNG")
        png_blobs.append((sz, bytes(buf.data())))

    # Standard PNG-in-ICO container (supported natively by Windows Vista/10/11 & windres)
    count = len(png_blobs)
    header = struct.pack("<HHH", 0, 1, count)
    offset = 6 + 16 * count
    entries = b""
    payload = b""
    for sz, blob in png_blobs:
        w = 0 if sz >= 256 else sz
        h = 0 if sz >= 256 else sz
        entries += struct.pack("<BBBBHHII", w, h, 0, 0, 1, 32, len(blob), offset)
        offset += len(blob)
        payload += blob

    with open(ico_path, "wb") as f:
        f.write(header + entries + payload)


LAUNCHER_CPP = r'''
#define UNICODE
#define _UNICODE
#include <windows.h>
#include <string>

static bool fileExists(const std::wstring& path) {
    DWORD attr = GetFileAttributesW(path.c_str());
    return (attr != INVALID_FILE_ATTRIBUTES && !(attr & FILE_ATTRIBUTE_DIRECTORY));
}

int WINAPI WinMain(HINSTANCE, HINSTANCE, LPSTR, int) {
    wchar_t exePath[MAX_PATH] = {0};
    GetModuleFileNameW(NULL, exePath, MAX_PATH);
    std::wstring exeStr(exePath);
    size_t slash = exeStr.find_last_of(L"\\/");
    std::wstring appDir = (slash != std::wstring::npos) ? exeStr.substr(0, slash) : L"D:\\HOT100_ACM_Studio";

    // Works both when run in-place, via Desktop shortcut, OR even if exe is copied to Desktop!
    if (!fileExists(appDir + L"\\app.py")) {
        appDir = L"D:\\HOT100_ACM_Studio";
    }
    std::wstring appPy = appDir + L"\\app.py";
    if (!fileExists(appPy)) {
        MessageBoxW(NULL, L"未找到 D:\\HOT100_ACM_Studio\\app.py，请检查程序目录。", L"HOT100 ACM Studio", MB_ICONERROR);
        return 1;
    }

    std::wstring pyw = L"__EMBEDDED_PYW__";
    if (!fileExists(pyw)) {
        wchar_t foundPyw[MAX_PATH] = {0};
        if (SearchPathW(NULL, L"pythonw.exe", NULL, MAX_PATH, foundPyw, NULL) > 0) {
            pyw = foundPyw;
        } else {
            pyw = L"pythonw.exe";
        }
    }

    std::wstring cmdLine = L"\"" + pyw + L"\" \"" + appPy + L"\"";
    STARTUPINFOW si = {0};
    si.cb = sizeof(si);
    si.dwFlags = STARTF_USESHOWWINDOW;
    si.wShowWindow = SW_HIDE;
    PROCESS_INFORMATION pi = {0};

    BOOL ok = CreateProcessW(
        NULL,
        &cmdLine[0],
        NULL,
        NULL,
        FALSE,
        CREATE_NO_WINDOW | DETACHED_PROCESS,
        NULL,
        appDir.c_str(),
        &si,
        &pi
    );

    if (!ok) {
        MessageBoxW(NULL, L"启动失败，请确认 D:\\Anaconda\\pythonw.exe 可用。", L"HOT100 ACM Studio", MB_ICONERROR);
        return 1;
    }

    CloseHandle(pi.hProcess);
    CloseHandle(pi.hThread);
    return 0;
}
'''


def build():
    os.makedirs(BUILD_DIR, exist_ok=True)
    ico_path = os.path.join(BUILD_DIR, "app.ico")
    rc_path = os.path.join(BUILD_DIR, "app.rc")
    res_path = os.path.join(BUILD_DIR, "app.res")
    cpp_path = os.path.join(BUILD_DIR, "launcher.cpp")

    generate_icon(ico_path)

    pyw_candidate = os.path.join(os.path.dirname(os.path.abspath(sys.executable)), "pythonw.exe")
    if not os.path.isfile(pyw_candidate):
        pyw_candidate = os.path.abspath(sys.executable)
    escaped_pyw = pyw_candidate.replace("\\", "\\\\")
    escaped_root = ROOT.replace("\\", "\\\\")
    cpp_src = LAUNCHER_CPP.replace("__EMBEDDED_PYW__", escaped_pyw).replace(r'L"D:\\HOT100_ACM_Studio"', f'L"{escaped_root}"')

    with open(rc_path, "w", encoding="utf-8") as f:
        f.write('1 ICON "app.ico"\n')
    with open(cpp_path, "w", encoding="utf-8") as f:
        f.write(cpp_src)

    gxx = shutil.which("g++") or r"D:\msys64\ucrt64\bin\g++.exe"
    windres = shutil.which("windres") or r"D:\msys64\ucrt64\bin\windres.exe"
    env = os.environ.copy()
    env["PATH"] = os.path.dirname(gxx) + os.pathsep + env.get("PATH", "")
    env["TMP"] = BUILD_DIR
    env["TEMP"] = BUILD_DIR

    r1 = subprocess.run([windres, rc_path, "-O", "coff", "-o", res_path], cwd=BUILD_DIR, env=env, capture_output=True, text=True)
    if r1.returncode != 0:
        print("windres failed:", r1.stderr)
        sys.exit(1)

    r2 = subprocess.run(
        [gxx, "-O2", "-s", "-mwindows", "-static", "-static-libgcc", "-static-libstdc++", cpp_path, res_path, "-o", OUT_EXE],
        cwd=BUILD_DIR,
        env=env,
        capture_output=True,
        text=True,
    )
    if r2.returncode != 0:
        print("g++ build failed:", r2.stderr)
        sys.exit(1)

    # Clean up temporary build artifacts
    shutil.rmtree(BUILD_DIR, ignore_errors=True)
    size_kb = os.path.getsize(OUT_EXE) / 1024.0
    print(f"BUILT OK: {OUT_EXE} ({size_kb:.1f} KB)")


if __name__ == "__main__":
    build()
