import glob
import json
import os
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)

from backend.judge import judge_submission


def verify_file(filepath: str):
    with open(filepath, encoding="utf-8") as f:
        items = json.load(f)
    ok_cnt = 0
    fails = []
    for p in items:
        pid = p["id"]
        code = p.get("solution_code", "")
        cases = p.get("judge_cases") or p.get("sample_cases") or []
        mode = p.get("judge_mode", "exact")
        if not code or not cases:
            fails.append((pid, "MISSING code or cases"))
            continue
        res = judge_submission(code, cases, mode, timeout_sec=3.0)
        if res["verdict"] == "AC":
            ok_cnt += 1
        else:
            detail = res.get("compile_error") or next((c for c in res.get("cases", []) if c["verdict"] != "AC"), res)
            fails.append((pid, res["verdict"], detail))
    print(f"[{os.path.basename(filepath)}] {ok_cnt}/{len(items)} AC")
    for fl in fails:
        print("  FAIL:", fl)
    return ok_cnt, len(items), fails


if __name__ == "__main__":
    targets = sys.argv[1:] or sorted(glob.glob(os.path.join(ROOT, "data", "problems_*.json")))
    tot_ok = 0
    tot_all = 0
    all_fails = []
    for t in targets:
        o, a, fl = verify_file(t)
        tot_ok += o
        tot_all += a
        all_fails.extend(fl)
    print(f"=== TOTAL: {tot_ok}/{tot_all} AC ===")
    sys.exit(0 if not all_fails else 1)
