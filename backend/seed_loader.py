import glob
import json
import os
from backend.db import BASE_DIR, get_conn, upsert_problem

DATA_DIR = os.path.join(BASE_DIR, "data")
SEED_VERSION = "hot100-acm-v1.0-102"

DEFAULT_STARTER = """#include <bits/stdc++.h>
using namespace std;

int main() {
    ios::sync_with_stdio(false);
    cin.tie(nullptr);

    // 请编写完整的 ACM 模式输入输出与解法

    return 0;
}
"""


def load_seed_problems(force: bool = False):
    # Fast path: if already seeded at this version, skip disk JSON parsing completely (<1ms!)
    if not force:
        conn = get_conn()
        ver_row = conn.execute("SELECT value FROM settings WHERE key='seed_version'").fetchone()
        cnt_row = conn.execute("SELECT COUNT(*) AS c FROM problems WHERE source='hot100'").fetchone()
        conn.close()
        if ver_row and ver_row["value"] == SEED_VERSION and cnt_row and cnt_row["c"] >= 100:
            return 0

    chat_notes = {}
    chat_path = os.path.join(DATA_DIR, "chat_notes_index.json")
    if os.path.isfile(chat_path):
        try:
            with open(chat_path, encoding="utf-8") as f:
                chat_notes = json.load(f)
        except Exception:
            chat_notes = {}

    files = sorted(glob.glob(os.path.join(DATA_DIR, "problems_*.json")))
    loaded = 0
    order = 1
    for fp in files:
        try:
            with open(fp, encoding="utf-8") as f:
                items = json.load(f)
        except Exception as e:
            print(f"[seed_loader] Failed to read {fp}: {e}")
            continue
        for item in items:
            if not item.get("starter_code"):
                item["starter_code"] = DEFAULT_STARTER
            if "order_idx" not in item:
                item["order_idx"] = order
            lc = item.get("lc_num")
            if lc is not None and str(lc) in chat_notes and not item.get("chat_history_note"):
                cn = chat_notes[str(lc)]
                qs = cn.get("user_questions", [])
                q_block = ""
                if qs:
                    q_block = "#### 当时你问过的关键问题\n" + "\n".join(f"- {q}" for q in qs) + "\n\n"
                item["chat_history_note"] = q_block + cn.get("chat_excerpt", "")
            upsert_problem(item)
            order += 1
            loaded += 1

    conn = get_conn()
    conn.execute(
        "INSERT INTO settings(key, value) VALUES ('seed_version', ?) "
        "ON CONFLICT(key) DO UPDATE SET value=excluded.value",
        (SEED_VERSION,),
    )
    conn.commit()
    conn.close()
    return loaded
