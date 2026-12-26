import contextlib
import math
import os
import shutil
import subprocess
import tempfile
import time
from backend.db import USER_DATA_DIR, get_settings, get_stress_cache, save_stress_cache
from backend.stress_gen import generate_stress_inputs

CREATE_NO_WINDOW = 0x08000000 if os.name == "nt" else 0


@contextlib.contextmanager
def _safe_temp_dir():
    """Windows-safe TemporaryDirectory that never throws WinError 5 when AV/WER locks crashed main.exe."""
    tmp_root = os.path.join(USER_DATA_DIR, "judge_tmp")
    os.makedirs(tmp_root, exist_ok=True)
    # Opportunistically sweep any previously locked leftover temp dirs (>30s old)
    now = time.time()
    try:
        for entry in os.scandir(tmp_root):
            if entry.is_dir():
                try:
                    if now - entry.stat().st_mtime > 30:
                        shutil.rmtree(entry.path, ignore_errors=True)
                except OSError:
                    pass
    except OSError:
        pass
    with tempfile.TemporaryDirectory(dir=tmp_root, ignore_cleanup_errors=True) as td:
        yield td


def _format_re_message(returncode: int, stderr: str) -> str:
    err = (stderr or "").strip()
    if err:
        return err[:4000]
    code_u32 = returncode & 0xFFFFFFFF
    hints = {
        0xC0000005: "运行时错误 (Segmentation Fault / 内存越界访问，退出码 0xC0000005)：请检查数组下标越界、空指针访问或循环条件写错。",
        0xC00000FD: "运行时错误 (Stack Overflow / 栈溢出，退出码 0xC00000FD)：请检查递归终止条件或是否陷入无限递归。",
        0xC0000094: "运行时错误 (Integer Divide by Zero / 除以零，退出码 0xC0000094)。",
        0xC0000409: "运行时错误 (Stack Buffer Overrun / 缓冲区溢出，退出码 0xC0000409)。",
    }
    if code_u32 in hints:
        return hints[code_u32]
    return f"运行时错误（非零退出码: {returncode}）"

COMMON_GXX_PATHS = [
    r"D:\msys64\ucrt64\bin\g++.exe",
    r"D:\msys64\mingw64\bin\g++.exe",
    r"C:\msys64\ucrt64\bin\g++.exe",
    r"C:\msys64\mingw64\bin\g++.exe",
    r"C:\MinGW\bin\g++.exe",
    r"C:\TDM-GCC-64\bin\g++.exe",
]


def detect_gxx(preferred: str = ""):
    if preferred and os.path.isfile(preferred):
        return preferred
    found = shutil.which("g++")
    if found and os.path.isfile(found):
        return found
    for p in COMMON_GXX_PATHS:
        if os.path.isfile(p):
            return p
    return None


def get_compiler_status():
    settings = get_settings()
    gxx = detect_gxx(settings.get("gxx_path", ""))
    if not gxx:
        return {"available": False, "path": "", "version": "未检测到 g++，请在设置中指定路径"}
    env = _build_env(gxx)
    try:
        res = subprocess.run(
            [gxx, "--version"],
            capture_output=True,
            text=True,
            timeout=5,
            env=env,
            creationflags=CREATE_NO_WINDOW,
        )
        ver = (res.stdout.splitlines()[0] if res.stdout else "g++ ready").strip()
        return {"available": True, "path": gxx, "version": ver}
    except Exception as e:
        return {"available": False, "path": gxx, "version": str(e)}


def _build_env(gxx_path: str):
    env = os.environ.copy()
    gxx_dir = os.path.dirname(os.path.abspath(gxx_path))
    env["PATH"] = gxx_dir + os.pathsep + env.get("PATH", "")
    # Keep compiler temporary files strictly inside project user_data (D:\), never C:\Temp
    judge_tmp = os.path.join(USER_DATA_DIR, "judge_tmp")
    os.makedirs(judge_tmp, exist_ok=True)
    env["TMP"] = judge_tmp
    env["TEMP"] = judge_tmp
    return env


def _normalize_lines(text: str):
    lines = [ln.rstrip() for ln in (text or "").replace("\r\n", "\n").replace("\r", "\n").split("\n")]
    while lines and lines[-1] == "":
        lines.pop()
    return lines


def compare_output(actual: str, expected: str, mode: str = "exact") -> bool:
    act_lines = _normalize_lines(actual)
    exp_lines = _normalize_lines(expected)

    if mode == "exact":
        return act_lines == exp_lines

    if mode == "unordered_tokens":
        a_tok = sorted(" ".join(act_lines).split())
        e_tok = sorted(" ".join(exp_lines).split())
        return a_tok == e_tok

    if mode == "unordered_lines":
        a = sorted(ln.strip() for ln in act_lines if ln.strip() != "")
        e = sorted(ln.strip() for ln in exp_lines if ln.strip() != "")
        return a == e

    if mode == "unordered_int_lists":
        def norm_lists(lines):
            parsed = []
            for ln in lines:
                s = ln.strip()
                if s == "" or s.upper() == "EMPTY":
                    parsed.append("EMPTY")
                else:
                    toks = s.split()
                    try:
                        toks = [str(int(x)) for x in sorted(int(x) for x in toks)]
                    except Exception:
                        toks = sorted(toks)
                    parsed.append(" ".join(toks))
            return sorted(parsed)
        return norm_lists(act_lines) == norm_lists(exp_lines)

    if mode == "unordered_int_sequences":
        # Preserve order INSIDE each line (e.g., permutations / N-queens), ignore order BETWEEN lines
        def norm_seqs(lines):
            parsed = []
            for ln in lines:
                s = ln.strip()
                if s == "" or s.upper() == "EMPTY":
                    parsed.append("EMPTY")
                else:
                    parsed.append(" ".join(s.split()))
            return sorted(parsed)
        return norm_seqs(act_lines) == norm_seqs(exp_lines)

    if mode == "unordered_string_lists":
        def norm_str_groups(lines):
            groups = []
            for ln in lines:
                toks = sorted(ln.strip().split())
                if toks:
                    groups.append(" ".join(toks))
            return sorted(groups)
        return norm_str_groups(act_lines) == norm_str_groups(exp_lines)

    if mode == "float_1e5":
        a_tok = " ".join(act_lines).split()
        e_tok = " ".join(exp_lines).split()
        if len(a_tok) != len(e_tok):
            return False
        for a, e in zip(a_tok, e_tok):
            try:
                fa, fe = float(a), float(e)
                if not math.isclose(fa, fe, rel_tol=1e-5, abs_tol=1e-5):
                    return False
            except Exception:
                if a != e:
                    return False
        return True

    return act_lines == exp_lines


def _compile_cpp(code: str, tmpdir: str, gxx: str, opt: str):
    src = os.path.join(tmpdir, "main.cpp")
    exe = os.path.join(tmpdir, "main.exe" if os.name == "nt" else "main")
    with open(src, "w", encoding="utf-8", newline="\n") as f:
        f.write(code)

    env = _build_env(gxx)
    opt_flag = opt if opt in ("-O0", "-O1", "-O2") else "-O2"
    cmd = [gxx, "-std=c++17", opt_flag, "-pipe", src, "-o", exe]
    t0 = time.perf_counter()
    try:
        res = subprocess.run(
            cmd,
            capture_output=True,
            text=True,
            encoding="utf-8",
            errors="replace",
            timeout=15,
            env=env,
            creationflags=CREATE_NO_WINDOW,
        )
    except subprocess.TimeoutExpired:
        return False, exe, 15000, "编译超时（>15s）"
    compile_ms = int((time.perf_counter() - t0) * 1000)
    if res.returncode != 0 or not os.path.isfile(exe):
        err_msg = (res.stderr or res.stdout or "未知编译错误").replace(src, "main.cpp").strip()
        return False, exe, compile_ms, err_msg
    return True, exe, compile_ms, (res.stderr or "").replace(src, "main.cpp").strip()


def _compute_expected_for_input(prob: dict, stdin_text: str, gxx: str):
    """Find expected output for stdin_text: instant sample match first, else run cached ref solution."""
    if not prob:
        return None
    norm_in = "\n".join(_normalize_lines(stdin_text))
    for sc in (prob.get("sample_cases") or []) + (prob.get("judge_cases") or []):
        if "\n".join(_normalize_lines(sc.get("input", ""))) == norm_in:
            return sc.get("output", "")

    sol_code = (prob.get("solution_code") or "").strip()
    pid = prob.get("id", "")
    if not sol_code or not pid:
        return None

    import hashlib
    ref_dir = os.path.join(USER_DATA_DIR, "ref_bins")
    os.makedirs(ref_dir, exist_ok=True)
    sig = hashlib.md5(sol_code.encode("utf-8")).hexdigest()[:10]
    safe_pid = "".join(c if c.isalnum() or c in "-_" else "_" for c in pid)
    ref_exe = os.path.join(ref_dir, f"{safe_pid}_{sig}" + (".exe" if os.name == "nt" else ""))
    env = _build_env(gxx)

    if not os.path.isfile(ref_exe):
        with _safe_temp_dir() as td:
            ok, tmp_exe, _, _ = _compile_cpp(sol_code, td, gxx, "-O2")
            if not ok:
                return None
            try:
                shutil.copy2(tmp_exe, ref_exe)
            except Exception:
                return None

    try:
        proc = subprocess.run(
            [ref_exe],
            input=stdin_text or "",
            capture_output=True,
            text=True,
            encoding="utf-8",
            errors="replace",
            timeout=2.5,
            env=env,
            creationflags=CREATE_NO_WINDOW,
        )
        if proc.returncode == 0:
            return proc.stdout
    except Exception:
        return None
    return None


def run_custom(code: str, stdin_text: str, timeout_sec: float = 2.5, prob: dict = None):
    settings = get_settings()
    gxx = detect_gxx(settings.get("gxx_path", ""))
    if not gxx:
        return {"ok": False, "verdict": "CE", "compile_error": "未找到 g++ 编译器，请在设置页面配置路径。"}

    with _safe_temp_dir() as td:
        ok, exe, compile_ms, cerr = _compile_cpp(code, td, gxx, settings.get("compile_opt", "-O2"))
        if not ok:
            return {
                "ok": False,
                "verdict": "CE",
                "compile_ms": compile_ms,
                "compile_error": cerr,
                "stdout": "",
                "stderr": "",
                "time_ms": 0,
            }

        env = _build_env(gxx)
        t0 = time.perf_counter()
        try:
            proc = subprocess.run(
                [exe],
                input=stdin_text or "",
                capture_output=True,
                text=True,
                encoding="utf-8",
                errors="replace",
                timeout=timeout_sec,
                env=env,
                creationflags=CREATE_NO_WINDOW,
            )
            run_ms = int((time.perf_counter() - t0) * 1000)
            if proc.returncode != 0:
                return {
                    "ok": False,
                    "verdict": "RE",
                    "compile_ms": compile_ms,
                    "time_ms": run_ms,
                    "exit_code": proc.returncode,
                    "stdout": proc.stdout[:12000],
                    "stderr": _format_re_message(proc.returncode, proc.stderr),
                }

            expected = _compute_expected_for_input(prob, stdin_text, gxx) if prob else None
            judge_mode = (prob.get("judge_mode", "exact") if prob else "exact")
            if expected is not None:
                matched = compare_output(proc.stdout, expected, judge_mode)
                return {
                    "ok": matched,
                    "verdict": "AC" if matched else "WA",
                    "compile_ms": compile_ms,
                    "time_ms": run_ms,
                    "exit_code": 0,
                    "stdout": proc.stdout[:12000],
                    "expected": expected[:12000],
                    "stderr": proc.stderr[:4000],
                    "warnings": cerr[:2000],
                }

            return {
                "ok": True,
                "verdict": "RUN",
                "compile_ms": compile_ms,
                "time_ms": run_ms,
                "exit_code": 0,
                "stdout": proc.stdout[:12000],
                "expected": None,
                "stderr": proc.stderr[:4000],
                "warnings": cerr[:2000],
            }
        except subprocess.TimeoutExpired:
            return {
                "ok": False,
                "verdict": "TLE",
                "compile_ms": compile_ms,
                "time_ms": int(timeout_sec * 1000),
                "stdout": "",
                "stderr": f"运行超时（超过 {timeout_sec}s），请检查是否存在死循环或复杂度过高。",
            }


def _preview(text: str, limit: int = 320) -> str:
    s = text or ""
    if len(s) <= limit:
        return s
    return s[:limit] + f"\n... (共 {len(s)} 字符，大数据已截断)"


def get_or_build_stress_cases(prob: dict):
    """Build (once per problem) and cache 2 deterministic large-scale OJ stress cases."""
    pid = prob.get("id", "")
    sol_code = (prob.get("solution_code") or "").strip()
    if not pid or not sol_code:
        return []

    cached = get_stress_cache(pid)
    if cached is not None:
        return cached

    inputs = generate_stress_inputs(pid)
    if not inputs:
        return []

    settings = get_settings()
    gxx = detect_gxx(settings.get("gxx_path", ""))
    if not gxx:
        return []

    built = []
    with _safe_temp_dir() as td:
        ok, exe, _, _ = _compile_cpp(sol_code, td, gxx, "-O2")
        if not ok:
            return []
        env = _build_env(gxx)
        for inp in inputs:
            try:
                proc = subprocess.run(
                    [exe],
                    input=inp,
                    capture_output=True,
                    text=True,
                    encoding="utf-8",
                    errors="replace",
                    timeout=3.0,
                    env=env,
                    creationflags=CREATE_NO_WINDOW,
                )
                if proc.returncode == 0 and proc.stdout != "":
                    built.append({"input": inp, "output": proc.stdout, "is_stress": True})
            except Exception:
                continue

    if built:
        save_stress_cache(pid, built)
    return built


def judge_submission(code: str, judge_cases: list, judge_mode: str = "exact", timeout_sec: float = 2.0):
    settings = get_settings()
    gxx = detect_gxx(settings.get("gxx_path", ""))
    if not gxx:
        return {
            "verdict": "CE",
            "passed_cases": 0,
            "total_cases": len(judge_cases),
            "max_time_ms": 0,
            "compile_ms": 0,
            "compile_error": "未找到 g++ 编译器，请在设置页面配置路径。",
            "cases": [],
        }

    with _safe_temp_dir() as td:
        ok, exe, compile_ms, cerr = _compile_cpp(code, td, gxx, settings.get("compile_opt", "-O2"))
        if not ok:
            return {
                "verdict": "CE",
                "passed_cases": 0,
                "total_cases": len(judge_cases),
                "max_time_ms": 0,
                "compile_ms": compile_ms,
                "compile_error": cerr[:6000],
                "cases": [],
            }

        env = _build_env(gxx)
        case_results = []
        passed = 0
        max_time_ms = 0
        overall = "AC"

        for idx, tc in enumerate(judge_cases, start=1):
            inp = tc.get("input", "")
            exp = tc.get("output", "")
            is_stress = bool(tc.get("is_stress", False))
            case_timeout = 1.0 if is_stress else timeout_sec
            t0 = time.perf_counter()
            try:
                proc = subprocess.run(
                    [exe],
                    input=inp,
                    capture_output=True,
                    text=True,
                    encoding="utf-8",
                    errors="replace",
                    timeout=case_timeout,
                    env=env,
                    creationflags=CREATE_NO_WINDOW,
                )
                run_ms = int((time.perf_counter() - t0) * 1000)
                max_time_ms = max(max_time_ms, run_ms)
                if proc.returncode != 0:
                    if overall == "AC":
                        overall = "RE"
                    case_results.append({
                        "index": idx,
                        "is_stress": is_stress,
                        "verdict": "RE",
                        "time_ms": run_ms,
                        "input": _preview(inp),
                        "expected": _preview(exp),
                        "actual": _preview(proc.stdout),
                        "stderr": _format_re_message(proc.returncode, proc.stderr)[:800],
                    })
                else:
                    matched = compare_output(proc.stdout, exp, judge_mode)
                    if matched:
                        passed += 1
                        case_results.append({
                            "index": idx,
                            "is_stress": is_stress,
                            "verdict": "AC",
                            "time_ms": run_ms,
                        })
                    else:
                        if overall == "AC":
                            overall = "WA"
                        case_results.append({
                            "index": idx,
                            "is_stress": is_stress,
                            "verdict": "WA",
                            "time_ms": run_ms,
                            "input": _preview(inp),
                            "expected": _preview(exp),
                            "actual": _preview(proc.stdout),
                        })
            except subprocess.TimeoutExpired:
                run_ms = int(case_timeout * 1000)
                max_time_ms = max(max_time_ms, run_ms)
                if overall == "AC":
                    overall = "TLE"
                case_results.append({
                    "index": idx,
                    "is_stress": is_stress,
                    "verdict": "TLE",
                    "time_ms": run_ms,
                    "input": _preview(inp),
                    "expected": _preview(exp),
                    "actual": "",
                    "stderr": f"超时 > {case_timeout}s（大数据集压测未通过，请优化时间复杂度）" if is_stress else f"超时 > {case_timeout}s",
                })

        return {
            "verdict": overall,
            "passed_cases": passed,
            "total_cases": len(judge_cases),
            "stress_count": sum(1 for tc in judge_cases if tc.get("is_stress")),
            "max_time_ms": max_time_ms,
            "compile_ms": compile_ms,
            "compile_error": "",
            "warnings": cerr[:1500],
            "cases": case_results,
        }
