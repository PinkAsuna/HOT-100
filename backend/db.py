import json
import os
import sqlite3
from datetime import datetime, date, timedelta

BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
USER_DATA_DIR = os.path.join(BASE_DIR, "user_data")
DB_PATH = os.path.join(USER_DATA_DIR, "hot100_acm.db")

DEFAULT_SETTINGS = {
    "gxx_path": "",
    "compile_opt": "-O2",
    "theme": "light",
    "lang": "zh",
    "blind_mode_default": "1",
    "gemini_api_key": "",
    "gemini_model": "gemini-2.5-flash",
    "default_draw_count": "2",
}


def get_conn():
    os.makedirs(USER_DATA_DIR, exist_ok=True)
    conn = sqlite3.connect(DB_PATH, timeout=15)
    try:
        conn.row_factory = sqlite3.Row
        conn.execute("PRAGMA journal_mode=WAL;")
        conn.execute("PRAGMA foreign_keys=ON;")
        return conn
    except Exception:
        conn.close()
        raise


def init_db():
    conn = get_conn()
    cur = conn.cursor()
    cur.executescript(
        """
        CREATE TABLE IF NOT EXISTS problems (
            id TEXT PRIMARY KEY,
            lc_num INTEGER,
            order_idx INTEGER DEFAULT 999,
            title TEXT NOT NULL,
            category TEXT NOT NULL,
            difficulty TEXT NOT NULL,
            source TEXT NOT NULL DEFAULT 'hot100',
            is_must_memorize INTEGER DEFAULT 0,
            statement TEXT NOT NULL,
            input_format TEXT NOT NULL,
            output_format TEXT NOT NULL,
            constraints_text TEXT DEFAULT '',
            sample_cases TEXT NOT NULL,
            judge_cases TEXT NOT NULL,
            judge_mode TEXT DEFAULT 'exact',
            starter_code TEXT DEFAULT '',
            hint_text TEXT DEFAULT '',
            solution_intuition TEXT DEFAULT '',
            solution_code TEXT DEFAULT '',
            chat_history_note TEXT DEFAULT '',
            tags_json TEXT DEFAULT '[]',
            created_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS submissions (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            problem_id TEXT NOT NULL,
            code TEXT NOT NULL,
            language TEXT DEFAULT 'cpp17',
            verdict TEXT NOT NULL,
            passed_cases INTEGER DEFAULT 0,
            total_cases INTEGER DEFAULT 0,
            max_time_ms INTEGER DEFAULT 0,
            elapsed_sec INTEGER DEFAULT 0,
            blind_mode INTEGER DEFAULT 1,
            details_json TEXT DEFAULT '{}',
            submitted_at TEXT NOT NULL,
            submitted_date TEXT NOT NULL,
            FOREIGN KEY (problem_id) REFERENCES problems(id) ON DELETE CASCADE
        );
        CREATE INDEX IF NOT EXISTS idx_sub_pid ON submissions(problem_id);
        CREATE INDEX IF NOT EXISTS idx_sub_date ON submissions(submitted_date);

        CREATE TABLE IF NOT EXISTS flashcard_state (
            problem_id TEXT PRIMARY KEY,
            mastery INTEGER DEFAULT 0,
            review_count INTEGER DEFAULT 0,
            last_reviewed_at TEXT,
            next_review_date TEXT,
            FOREIGN KEY (problem_id) REFERENCES problems(id) ON DELETE CASCADE
        );

        CREATE TABLE IF NOT EXISTS drafts (
            problem_id TEXT PRIMARY KEY,
            code TEXT NOT NULL,
            updated_at TEXT NOT NULL,
            FOREIGN KEY (problem_id) REFERENCES problems(id) ON DELETE CASCADE
        );

        CREATE TABLE IF NOT EXISTS settings (
            key TEXT PRIMARY KEY,
            value TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS stress_cache (
            problem_id TEXT PRIMARY KEY,
            cases_json TEXT NOT NULL,
            updated_at TEXT NOT NULL
        );
        """
    )
    for k, v in DEFAULT_SETTINGS.items():
        cur.execute("INSERT OR IGNORE INTO settings(key, value) VALUES (?, ?)", (k, v))
    conn.commit()
    conn.close()


def get_stress_cache(pid: str):
    conn = get_conn()
    row = conn.execute("SELECT cases_json FROM stress_cache WHERE problem_id=?", (pid,)).fetchone()
    conn.close()
    if not row:
        return None
    try:
        return json.loads(row["cases_json"])
    except Exception:
        return None


def save_stress_cache(pid: str, cases: list):
    conn = get_conn()
    now = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
    conn.execute(
        "INSERT INTO stress_cache(problem_id, cases_json, updated_at) VALUES (?, ?, ?) "
        "ON CONFLICT(problem_id) DO UPDATE SET cases_json=excluded.cases_json, updated_at=excluded.updated_at",
        (pid, json.dumps(cases, ensure_ascii=False), now),
    )
    conn.commit()
    conn.close()


def get_settings():
    conn = get_conn()
    rows = conn.execute("SELECT key, value FROM settings").fetchall()
    conn.close()
    res = dict(DEFAULT_SETTINGS)
    for r in rows:
        res[r["key"]] = r["value"]
    return res


def update_settings(patch: dict):
    conn = get_conn()
    for k, v in patch.items():
        if k in DEFAULT_SETTINGS:
            conn.execute(
                "INSERT INTO settings(key, value) VALUES (?, ?) "
                "ON CONFLICT(key) DO UPDATE SET value=excluded.value",
                (k, str(v)),
            )
    conn.commit()
    conn.close()
    return get_settings()


def row_to_problem(row, include_solution=True):
    d = dict(row)
    for field in ("sample_cases", "judge_cases", "tags_json"):
        try:
            d[field] = json.loads(d[field]) if d.get(field) else []
        except Exception:
            d[field] = []
    d["tags"] = d.pop("tags_json", [])
    d["is_must_memorize"] = bool(d.get("is_must_memorize", 0))
    if not include_solution:
        d["judge_cases_count"] = len(d.get("judge_cases", []))
        d.pop("judge_cases", None)
    return d


def upsert_problem(p: dict):
    conn = get_conn()
    now = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
    conn.execute(
        """
        INSERT INTO problems (
            id, lc_num, order_idx, title, category, difficulty, source,
            is_must_memorize, statement, input_format, output_format, constraints_text,
            sample_cases, judge_cases, judge_mode, starter_code,
            hint_text, solution_intuition, solution_code, chat_history_note, tags_json, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET
            lc_num=excluded.lc_num,
            order_idx=excluded.order_idx,
            title=excluded.title,
            category=excluded.category,
            difficulty=excluded.difficulty,
            source=excluded.source,
            is_must_memorize=excluded.is_must_memorize,
            statement=excluded.statement,
            input_format=excluded.input_format,
            output_format=excluded.output_format,
            constraints_text=excluded.constraints_text,
            sample_cases=excluded.sample_cases,
            judge_cases=excluded.judge_cases,
            judge_mode=excluded.judge_mode,
            starter_code=excluded.starter_code,
            hint_text=excluded.hint_text,
            solution_intuition=excluded.solution_intuition,
            solution_code=excluded.solution_code,
            chat_history_note=excluded.chat_history_note,
            tags_json=excluded.tags_json
        """,
        (
            p["id"],
            p.get("lc_num"),
            p.get("order_idx", 999),
            p["title"],
            p.get("category", "自定义题"),
            p.get("difficulty", "中等"),
            p.get("source", "hot100"),
            1 if p.get("is_must_memorize") else 0,
            p["statement"],
            p["input_format"],
            p["output_format"],
            p.get("constraints_text", ""),
            json.dumps(p.get("sample_cases", []), ensure_ascii=False),
            json.dumps(p.get("judge_cases", []), ensure_ascii=False),
            p.get("judge_mode", "exact"),
            p.get("starter_code", ""),
            p.get("hint_text", ""),
            p.get("solution_intuition", ""),
            p.get("solution_code", ""),
            p.get("chat_history_note", ""),
            json.dumps(p.get("tags", []), ensure_ascii=False),
            p.get("created_at", now),
        ),
    )
    conn.commit()
    conn.close()


def delete_problem(pid: str):
    conn = get_conn()
    row = conn.execute("SELECT source FROM problems WHERE id=?", (pid,)).fetchone()
    if not row:
        conn.close()
        return False, "题目不存在"
    if row["source"] == "hot100":
        conn.close()
        return False, "内置 HOT 100 题目不允许删除"
    conn.execute("DELETE FROM problems WHERE id=?", (pid,))
    conn.commit()
    conn.close()
    return True, "已删除"


def list_problems_with_stats():
    conn = get_conn()
    rows = conn.execute(
        """
        SELECT
            p.id, p.lc_num, p.order_idx, p.title, p.category, p.difficulty,
            p.source, p.is_must_memorize, p.judge_mode, p.created_at,
            p.hint_text, p.chat_history_note,
            COALESCE(f.mastery, 0) AS mastery,
            COALESCE(f.review_count, 0) AS review_count,
            f.last_reviewed_at,
            (SELECT COUNT(*) FROM submissions s WHERE s.problem_id = p.id) AS total_submissions,
            (SELECT COUNT(*) FROM submissions s WHERE s.problem_id = p.id AND s.verdict = 'AC') AS ac_count,
            (SELECT MIN(s.elapsed_sec) FROM submissions s WHERE s.problem_id = p.id AND s.verdict = 'AC' AND s.elapsed_sec > 0) AS best_elapsed_sec,
            (SELECT s.verdict FROM submissions s WHERE s.problem_id = p.id ORDER BY s.id DESC LIMIT 1) AS last_verdict,
            (SELECT s.submitted_at FROM submissions s WHERE s.problem_id = p.id ORDER BY s.id DESC LIMIT 1) AS last_submitted_at
        FROM problems p
        LEFT JOIN flashcard_state f ON f.problem_id = p.id
        ORDER BY
            CASE p.source WHEN 'hot100' THEN 0 WHEN 'hybrid' THEN 1 ELSE 2 END,
            p.order_idx ASC,
            p.id ASC
        """
    ).fetchall()
    conn.close()
    result = []
    for r in rows:
        item = dict(r)
        item["is_must_memorize"] = bool(item["is_must_memorize"])
        item["has_chat_note"] = bool(item.pop("chat_history_note", ""))
        item["solved"] = (item["ac_count"] or 0) > 0
        result.append(item)
    return result


def get_problem_detail(pid: str):
    conn = get_conn()
    row = conn.execute("SELECT * FROM problems WHERE id=?", (pid,)).fetchone()
    if not row:
        conn.close()
        return None
    prob = row_to_problem(row, include_solution=True)
    prob["judge_cases_count"] = len(prob.get("judge_cases", []))
    # keep judge_cases only for count + hidden flag on frontend (don't spoil hidden cases unless editing)
    draft = conn.execute("SELECT code, updated_at FROM drafts WHERE problem_id=?", (pid,)).fetchone()
    prob["draft_code"] = draft["code"] if draft else None
    prob["draft_updated_at"] = draft["updated_at"] if draft else None

    fc = conn.execute("SELECT * FROM flashcard_state WHERE problem_id=?", (pid,)).fetchone()
    prob["flashcard"] = dict(fc) if fc else {"problem_id": pid, "mastery": 0, "review_count": 0, "last_reviewed_at": None, "next_review_date": None}

    subs = conn.execute(
        """
        SELECT id, problem_id, code, verdict, passed_cases, total_cases,
               max_time_ms, elapsed_sec, blind_mode, details_json, submitted_at, submitted_date
        FROM submissions WHERE problem_id=? ORDER BY id DESC LIMIT 40
        """,
        (pid,),
    ).fetchall()
    sub_list = []
    for s in subs:
        sd = dict(s)
        try:
            sd["details"] = json.loads(sd.pop("details_json") or "{}")
        except Exception:
            sd["details"] = {}
        sub_list.append(sd)
    prob["submissions"] = sub_list
    conn.close()
    return prob


def save_draft(pid: str, code: str):
    conn = get_conn()
    now = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
    conn.execute(
        """
        INSERT INTO drafts(problem_id, code, updated_at) VALUES (?, ?, ?)
        ON CONFLICT(problem_id) DO UPDATE SET code=excluded.code, updated_at=excluded.updated_at
        """,
        (pid, code, now),
    )
    conn.commit()
    conn.close()
    return now


def record_submission(pid: str, code: str, verdict: str, passed: int, total: int, max_time_ms: int, elapsed_sec: int, blind_mode: bool, details: dict):
    conn = get_conn()
    now_dt = datetime.now()
    now_str = now_dt.strftime("%Y-%m-%d %H:%M:%S")
    today_str = now_dt.strftime("%Y-%m-%d")
    cur = conn.execute(
        """
        INSERT INTO submissions(
            problem_id, code, language, verdict, passed_cases, total_cases,
            max_time_ms, elapsed_sec, blind_mode, details_json, submitted_at, submitted_date
        ) VALUES (?, ?, 'cpp17', ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """,
        (
            pid,
            code,
            verdict,
            passed,
            total,
            max_time_ms,
            max(0, int(elapsed_sec or 0)),
            1 if blind_mode else 0,
            json.dumps(details, ensure_ascii=False),
            now_str,
            today_str,
        ),
    )
    sub_id = cur.lastrowid
    conn.commit()
    conn.close()
    return {
        "id": sub_id,
        "problem_id": pid,
        "verdict": verdict,
        "passed_cases": passed,
        "total_cases": total,
        "max_time_ms": max_time_ms,
        "elapsed_sec": max(0, int(elapsed_sec or 0)),
        "blind_mode": bool(blind_mode),
        "details": details,
        "submitted_at": now_str,
        "submitted_date": today_str,
    }


def update_submission_elapsed(sub_id: int, elapsed_sec: int):
    sec = max(0, int(elapsed_sec))
    conn = get_conn()
    cur = conn.execute("UPDATE submissions SET elapsed_sec=? WHERE id=?", (sec, int(sub_id)))
    if cur.rowcount == 0:
        conn.close()
        return None
    row = conn.execute("SELECT * FROM submissions WHERE id=?", (int(sub_id),)).fetchone()
    conn.commit()
    conn.close()
    return dict(row) if row else None


def rate_flashcard(pid: str, mastery: int):
    mastery = max(1, min(3, int(mastery)))
    interval_days = {1: 1, 2: 3, 3: 10}[mastery]
    now = datetime.now()
    next_day = (now.date() + timedelta(days=interval_days)).strftime("%Y-%m-%d")
    now_str = now.strftime("%Y-%m-%d %H:%M:%S")
    conn = get_conn()
    conn.execute(
        """
        INSERT INTO flashcard_state(problem_id, mastery, review_count, last_reviewed_at, next_review_date)
        VALUES (?, ?, 1, ?, ?)
        ON CONFLICT(problem_id) DO UPDATE SET
            mastery=excluded.mastery,
            review_count=flashcard_state.review_count + 1,
            last_reviewed_at=excluded.last_reviewed_at,
            next_review_date=excluded.next_review_date
        """,
        (pid, mastery, now_str, next_day),
    )
    row = conn.execute("SELECT * FROM flashcard_state WHERE problem_id=?", (pid,)).fetchone()
    conn.commit()
    conn.close()
    return dict(row)


def get_calendar_summary():
    conn = get_conn()
    rows = conn.execute(
        """
        SELECT
            s.submitted_date AS day,
            COUNT(*) AS total_submissions,
            SUM(CASE WHEN s.verdict = 'AC' THEN 1 ELSE 0 END) AS ac_submissions,
            COUNT(DISTINCT s.problem_id) AS attempted_problems,
            COUNT(DISTINCT CASE WHEN s.verdict = 'AC' THEN s.problem_id END) AS solved_problems,
            SUM(s.elapsed_sec) AS total_elapsed_sec
        FROM submissions s
        GROUP BY s.submitted_date
        ORDER BY s.submitted_date ASC
        """
    ).fetchall()
    conn.close()
    days = {r["day"]: dict(r) for r in rows}

    # compute current streak & longest streak
    today = date.today()
    cur_streak = 0
    d = today
    if d.strftime("%Y-%m-%d") not in days:
        d = today - timedelta(days=1)
    while d.strftime("%Y-%m-%d") in days:
        cur_streak += 1
        d -= timedelta(days=1)

    sorted_dates = sorted(datetime.strptime(k, "%Y-%m-%d").date() for k in days.keys())
    longest_streak = 0
    run = 0
    prev = None
    for dt in sorted_dates:
        if prev and (dt - prev).days == 1:
            run += 1
        else:
            run = 1
        longest_streak = max(longest_streak, run)
        prev = dt

    today_str = today.strftime("%Y-%m-%d")
    today_info = days.get(today_str, {
        "day": today_str,
        "total_submissions": 0,
        "ac_submissions": 0,
        "attempted_problems": 0,
        "solved_problems": 0,
        "total_elapsed_sec": 0,
    })

    return {
        "days": days,
        "today": today_info,
        "current_streak": cur_streak,
        "longest_streak": longest_streak,
        "active_days": len(days),
    }


def get_submissions_by_date(day_str: str):
    conn = get_conn()
    rows = conn.execute(
        """
        SELECT
            s.id, s.problem_id, s.code, s.verdict, s.passed_cases, s.total_cases,
            s.max_time_ms, s.elapsed_sec, s.blind_mode, s.details_json,
            s.submitted_at, s.submitted_date,
            p.lc_num, p.title, p.category, p.difficulty, p.source
        FROM submissions s
        JOIN problems p ON p.id = s.problem_id
        WHERE s.submitted_date = ?
        ORDER BY s.id DESC
        """,
        (day_str,),
    ).fetchall()
    conn.close()
    out = []
    for r in rows:
        item = dict(r)
        try:
            item["details"] = json.loads(item.pop("details_json") or "{}")
        except Exception:
            item["details"] = {}
        out.append(item)
    return out


def get_recent_submissions(limit=60, problem_id=None, verdict=None):
    conn = get_conn()
    clauses = []
    params = []
    if problem_id:
        clauses.append("s.problem_id = ?")
        params.append(problem_id)
    if verdict:
        clauses.append("s.verdict = ?")
        params.append(verdict)
    where = ("WHERE " + " AND ".join(clauses)) if clauses else ""
    params.append(limit)
    rows = conn.execute(
        f"""
        SELECT
            s.id, s.problem_id, s.code, s.verdict, s.passed_cases, s.total_cases,
            s.max_time_ms, s.elapsed_sec, s.blind_mode, s.details_json,
            s.submitted_at, s.submitted_date,
            p.lc_num, p.title, p.category, p.difficulty, p.source
        FROM submissions s
        JOIN problems p ON p.id = s.problem_id
        {where}
        ORDER BY s.id DESC
        LIMIT ?
        """,
        params,
    ).fetchall()
    conn.close()
    out = []
    for r in rows:
        item = dict(r)
        try:
            item["details"] = json.loads(item.pop("details_json") or "{}")
        except Exception:
            item["details"] = {}
        out.append(item)
    return out
