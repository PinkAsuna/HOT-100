import os
import random
import time
from datetime import date
from flask import Flask, Response, jsonify, request, send_from_directory

from backend.db import (
    BASE_DIR,
    delete_problem,
    get_calendar_summary,
    get_problem_detail,
    get_recent_submissions,
    get_settings,
    get_submissions_by_date,
    init_db,
    list_problems_with_stats,
    rate_flashcard,
    record_submission,
    save_draft,
    update_settings,
    update_submission_elapsed,
    upsert_problem,
)
from backend.gemini_synth import DEFAULT_STARTER, synthesize_hybrid_problem
from backend.judge import get_compiler_status, get_or_build_stress_cases, judge_submission, run_custom
from backend.seed_loader import load_seed_problems

FRONTEND_DIR = os.path.join(BASE_DIR, "frontend")


def _compute_backend_sig():
    parts = []
    bdir = os.path.dirname(os.path.abspath(__file__))
    for fn in sorted(os.listdir(bdir)):
        if fn.endswith(".py"):
            p = os.path.join(bdir, fn)
            parts.append(f"{fn}:{int(os.path.getmtime(p))}")
    return "|".join(parts)


BACKEND_SIG = _compute_backend_sig()


def create_app():
    init_db()
    load_seed_problems()

    app = Flask(__name__, static_folder=FRONTEND_DIR, static_url_path="")
    app.config["LAST_HEARTBEAT"] = time.time()
    app.config["ACTIVE_CLIENTS"] = 0
    app.config["SHUTDOWN_REQUESTED"] = False

    @app.route("/api/heartbeat", methods=["POST"])
    def api_heartbeat():
        app.config["LAST_HEARTBEAT"] = time.time()
        return jsonify({"ok": True, "sig": BACKEND_SIG})

    @app.route("/api/shutdown", methods=["POST"])
    def api_shutdown():
        app.config["SHUTDOWN_REQUESTED"] = True
        return jsonify({"ok": True})

    @app.route("/api/stream")
    def api_stream():
        def gen():
            app.config["ACTIVE_CLIENTS"] = app.config.get("ACTIVE_CLIENTS", 0) + 1
            app.config["LAST_HEARTBEAT"] = time.time()
            try:
                yield ": connected\n\n"
                while True:
                    time.sleep(2.0)
                    app.config["LAST_HEARTBEAT"] = time.time()
                    yield ": ping\n\n"
            except (GeneratorExit, BrokenPipeError, ConnectionResetError, ConnectionAbortedError, OSError):
                pass
            finally:
                app.config["ACTIVE_CLIENTS"] = max(0, app.config.get("ACTIVE_CLIENTS", 1) - 1)
                app.config["LAST_HEARTBEAT"] = time.time()

        return Response(gen(), mimetype="text/event-stream", headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"})

    @app.route("/")
    def index():
        return send_from_directory(FRONTEND_DIR, "index.html")

    @app.route("/api/bootstrap")
    def api_bootstrap():
        probs = list_problems_with_stats()
        cal = get_calendar_summary()
        settings = get_settings()
        compiler = get_compiler_status()

        categories = []
        seen = set()
        for p in probs:
            c = p["category"]
            if c not in seen:
                seen.add(c)
                categories.append(c)

        hot_total = sum(1 for p in probs if p["source"] == "hot100")
        hot_solved = sum(1 for p in probs if p["source"] == "hot100" and p["solved"])
        must_total = sum(1 for p in probs if p["is_must_memorize"])
        must_mastered = sum(1 for p in probs if p["is_must_memorize"] and (p["mastery"] or 0) >= 3)

        # mask api key slightly for safe display while keeping presence indicator
        safe_settings = dict(settings)
        safe_settings["has_gemini_key"] = bool((settings.get("gemini_api_key") or "").strip())

        return jsonify({
            "stats": {
                "total_problems": len(probs),
                "hot100_total": hot_total,
                "hot100_solved": hot_solved,
                "must_total": must_total,
                "must_mastered": must_mastered,
                "today_solved": cal["today"]["solved_problems"],
                "today_submissions": cal["today"]["total_submissions"],
                "current_streak": cal["current_streak"],
                "longest_streak": cal["longest_streak"],
            },
            "categories": categories,
            "settings": safe_settings,
            "compiler": compiler,
        })

    @app.route("/api/problems")
    def api_problems():
        return jsonify({"problems": list_problems_with_stats()})

    @app.route("/api/problems/<pid>")
    def api_problem_detail(pid):
        prob = get_problem_detail(pid)
        if not prob:
            return jsonify({"error": "题目不存在"}), 404
        return jsonify({"problem": prob})

    @app.route("/api/draw", methods=["POST"])
    def api_draw():
        body = request.get_json(silent=True) or {}
        count = max(1, min(10, int(body.get("count", 2))))
        categories = body.get("categories") or []
        difficulties = body.get("difficulties") or []
        sources = body.get("sources") or []
        only_unsolved = bool(body.get("only_unsolved", False))
        only_must = bool(body.get("only_must_memorize", False))
        exclude_ids = set(body.get("exclude_ids") or [])

        probs = list_problems_with_stats()
        pool = []
        for p in probs:
            if p["id"] in exclude_ids:
                continue
            if categories and p["category"] not in categories:
                continue
            if difficulties and p["difficulty"] not in difficulties:
                continue
            if sources and p["source"] not in sources:
                continue
            if only_unsolved and p["solved"]:
                continue
            if only_must and not p["is_must_memorize"]:
                continue
            pool.append(p)

        if not pool:
            return jsonify({"error": "当前筛选条件下没有可抽取的题目，请放宽条件。"}), 400

        # Encourage diverse categories when drawing randomly!
        random.shuffle(pool)
        picked = []
        used_cats = set()
        for p in pool:
            if len(picked) >= count:
                break
            if p["category"] not in used_cats:
                picked.append(p)
                used_cats.add(p["category"])
        if len(picked) < count:
            picked_ids = {x["id"] for x in picked}
            for p in pool:
                if len(picked) >= count:
                    break
                if p["id"] not in picked_ids:
                    picked.append(p)
                    picked_ids.add(p["id"])

        return jsonify({"drawn": picked, "pool_size": len(pool)})

    @app.route("/api/draft/<pid>", methods=["POST"])
    def api_save_draft(pid):
        body = request.get_json(silent=True) or {}
        code = body.get("code", "")
        ts = save_draft(pid, code)
        return jsonify({"ok": True, "updated_at": ts})

    @app.route("/api/run", methods=["POST"])
    def api_run():
        body = request.get_json(silent=True) or {}
        code = body.get("code", "")
        stdin_text = body.get("stdin", "")
        pid = body.get("problem_id", "")
        prob = get_problem_detail(pid) if pid else None
        res = run_custom(code, stdin_text, prob=prob)
        return jsonify(res)

    @app.route("/api/submit", methods=["POST"])
    def api_submit():
        body = request.get_json(silent=True) or {}
        pid = body.get("problem_id", "")
        code = body.get("code", "")
        elapsed_sec = int(body.get("elapsed_sec", 0) or 0)
        blind_mode = bool(body.get("blind_mode", True))

        prob = get_problem_detail(pid)
        if not prob:
            return jsonify({"error": "题目不存在"}), 404

        save_draft(pid, code)
        base_cases = prob.get("judge_cases") or prob.get("sample_cases") or []
        stress_cases = get_or_build_stress_cases(prob)
        all_cases = list(base_cases) + list(stress_cases)
        jres = judge_submission(code, all_cases, prob.get("judge_mode", "exact"))
        sub = record_submission(
            pid=pid,
            code=code,
            verdict=jres["verdict"],
            passed=jres["passed_cases"],
            total=jres["total_cases"],
            max_time_ms=jres["max_time_ms"],
            elapsed_sec=elapsed_sec,
            blind_mode=blind_mode,
            details=jres,
        )
        return jsonify({"submission": sub, "judge": jres})

    @app.route("/api/calendar")
    def api_calendar():
        return jsonify(get_calendar_summary())

    @app.route("/api/calendar/<day_str>")
    def api_calendar_day(day_str):
        subs = get_submissions_by_date(day_str)
        return jsonify({"date": day_str, "submissions": subs})

    @app.route("/api/submissions")
    def api_submissions():
        pid = request.args.get("problem_id")
        verdict = request.args.get("verdict")
        limit = min(200, int(request.args.get("limit", 80)))
        return jsonify({"submissions": get_recent_submissions(limit=limit, problem_id=pid, verdict=verdict)})

    @app.route("/api/submissions/<int:sub_id>", methods=["PATCH"])
    def api_update_submission(sub_id):
        body = request.get_json(silent=True) or {}
        if "elapsed_sec" not in body:
            return jsonify({"error": "缺少 elapsed_sec 参数"}), 400
        try:
            elapsed_sec = max(0, int(body.get("elapsed_sec", 0)))
        except (TypeError, ValueError):
            return jsonify({"error": "用时格式无效"}), 400
        updated = update_submission_elapsed(sub_id, elapsed_sec)
        if not updated:
            return jsonify({"error": "提交记录不存在"}), 404
        return jsonify({"ok": True, "submission": updated})

    @app.route("/api/flashcards")
    def api_flashcards():
        mode = request.args.get("mode", "all")  # all | must | weak | category
        category = request.args.get("category", "")
        shuffle_flag = request.args.get("shuffle", "0") == "1"

        probs = list_problems_with_stats()
        filtered = []
        for p in probs:
            if mode == "must" and not p["is_must_memorize"]:
                continue
            if mode == "weak" and (p["mastery"] or 0) >= 3:
                continue
            if category and p["category"] != category:
                continue
            filtered.append(p)

        if shuffle_flag:
            random.shuffle(filtered)
        else:
            # Weak & must-memorize first
            filtered.sort(key=lambda x: (x["mastery"] or 0, 0 if x["is_must_memorize"] else 1, x["order_idx"]))

        # attach solution & hint & statement for instant 3D card flip
        cards = []
        for p in filtered:
            det = get_problem_detail(p["id"])
            if det:
                det.pop("judge_cases", None)
                det["solved"] = p["solved"]
                det["mastery"] = p["mastery"] or 0
                det["review_count"] = p["review_count"] or 0
                cards.append(det)
        return jsonify({"cards": cards})

    @app.route("/api/flashcards/<pid>/rate", methods=["POST"])
    def api_flashcard_rate(pid):
        body = request.get_json(silent=True) or {}
        mastery = int(body.get("mastery", 2))
        state = rate_flashcard(pid, mastery)
        return jsonify({"ok": True, "flashcard": state})

    @app.route("/api/custom_problems", methods=["POST"])
    def api_create_custom_problem():
        body = request.get_json(silent=True) or {}
        title = (body.get("title") or "").strip()
        statement = (body.get("statement") or "").strip()
        if not title or not statement:
            return jsonify({"error": "题目标题和题面描述不能为空"}), 400

        sample_cases = body.get("sample_cases") or []
        judge_cases = body.get("judge_cases") or sample_cases
        if not judge_cases:
            return jsonify({"error": "请至少提供 1 组测试用例"}), 400

        pid = (body.get("id") or "").strip() or f"CUSTOM-{int(time.time())}"
        verify_res = None
        sol_code = body.get("solution_code", "")
        if body.get("verify_solution") and sol_code.strip():
            verify_res = judge_submission(sol_code, judge_cases, body.get("judge_mode", "exact"))

        prob = {
            "id": pid,
            "lc_num": None,
            "order_idx": 950,
            "title": title,
            "category": (body.get("category") or "自定义题").strip(),
            "difficulty": body.get("difficulty", "中等"),
            "source": "custom",
            "is_must_memorize": bool(body.get("is_must_memorize", False)),
            "statement": statement,
            "input_format": body.get("input_format", "按题目描述从标准输入读入"),
            "output_format": body.get("output_format", "按题目描述输出到标准输出"),
            "constraints_text": body.get("constraints_text", ""),
            "sample_cases": sample_cases or judge_cases[:2],
            "judge_cases": judge_cases,
            "judge_mode": body.get("judge_mode", "exact"),
            "starter_code": body.get("starter_code") or DEFAULT_STARTER,
            "hint_text": body.get("hint_text", ""),
            "solution_intuition": body.get("solution_intuition", ""),
            "solution_code": sol_code,
            "chat_history_note": "",
            "tags": ["自定义"],
        }
        upsert_problem(prob)
        return jsonify({"ok": True, "problem": prob, "verify": verify_res})

    @app.route("/api/custom_problems/<pid>", methods=["DELETE"])
    def api_delete_custom_problem(pid):
        ok, msg = delete_problem(pid)
        return jsonify({"ok": ok, "message": msg}), (200 if ok else 400)

    @app.route("/api/ai/synthesize", methods=["POST"])
    def api_ai_synthesize():
        body = request.get_json(silent=True) or {}
        seed_ids = body.get("problem_ids") or []
        use_today = bool(body.get("use_today", False))
        custom_req = (body.get("requirement") or "").strip()

        if use_today:
            today_subs = get_submissions_by_date(date.today().strftime("%Y-%m-%d"))
            seen = []
            for s in today_subs:
                if s["problem_id"] not in seen:
                    seen.append(s["problem_id"])
            seed_ids = seen[:3]

        if not seed_ids:
            # pick 2 random HOT100 problems as default inspiration
            probs = [p for p in list_problems_with_stats() if p["source"] == "hot100"]
            seed_ids = [p["id"] for p in random.sample(probs, min(2, len(probs)))]

        seeds = []
        for pid in seed_ids[:4]:
            det = get_problem_detail(pid)
            if det:
                seeds.append(det)

        if not seeds:
            return jsonify({"error": "没有找到可用的源题目"}), 400

        ok, msg, data = synthesize_hybrid_problem(seeds, custom_req)
        if not ok:
            return jsonify({"ok": False, "error": msg}), 400
        return jsonify({"ok": True, "message": msg, "data": data})

    @app.route("/api/settings", methods=["GET", "POST"])
    def api_settings():
        if request.method == "POST":
            body = request.get_json(silent=True) or {}
            updated = update_settings(body)
            return jsonify({"ok": True, "settings": updated, "compiler": get_compiler_status()})
        return jsonify({"settings": get_settings(), "compiler": get_compiler_status()})

    return app


if __name__ == "__main__":
    app = create_app()
    app.run(host="127.0.0.1", port=5179, debug=False, threaded=True)
