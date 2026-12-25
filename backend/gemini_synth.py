import json
import re
import time
import requests
from backend.db import get_settings, upsert_problem
from backend.judge import judge_submission


DEFAULT_STARTER = """#include <bits/stdc++.h>
using namespace std;

int main() {
    ios::sync_with_stdio(false);
    cin.tie(nullptr);

    // 请在此编写完整的 ACM 输入输出与核心解法

    return 0;
}
"""


def synthesize_hybrid_problem(seed_problems: list, custom_requirement: str = ""):
    settings = get_settings()
    api_key = (settings.get("gemini_api_key") or "").strip()
    model = (settings.get("gemini_model") or "gemini-2.5-flash").strip()
    if not api_key:
        return False, "尚未配置 Gemini API Key，请先在右上角「设置」中填入（仅保存在本地 SQLite，不会上传）。", None

    seed_desc = "\n".join(
        f"- [{p.get('id')}] {p.get('title')}（分类：{p.get('category')}，难度：{p.get('difficulty')}）：{p.get('statement', '')[:220]}"
        for p in seed_problems
    )

    prompt = f"""你是一位资深大厂算法面试官和 ACM 出题人。
请根据以下选定的 LeetCode HOT 100 题目，**有机融合它们的核心思想**，原创设计一道 **大厂手搓 ACM 模式（完整 cin/cout 输入输出）综合面试题**。

【源题目】：
{seed_desc}

【额外要求】：{custom_requirement or '难度控制在中等偏上，代码量 30~60 行，适合 25 分钟面试手搓；输入输出清晰无歧义。'}

请**严格输出一个纯 JSON 对象**（不要加 ```json 以外的任何说明），字段必须完全符合以下格式：
{{
  "title": "中文题目标题（简洁有辨识度）",
  "difficulty": "中等",
  "statement": "清晰完整的中文题面描述（Markdown 格式）",
  "input_format": "明确的 ACM 标准输入格式说明",
  "output_format": "明确的 ACM 标准输出格式说明",
  "constraints_text": "数据范围说明，如 1 <= n <= 10^5",
  "judge_mode": "exact",
  "sample_cases": [
    {{"input": "样例1输入", "output": "样例1输出", "explanation": "简要说明"}},
    {{"input": "样例2输入", "output": "样例2输出", "explanation": "简要说明"}}
  ],
  "judge_cases": [
    {{"input": "测试1输入", "output": "测试1输出"}},
    {{"input": "测试2输入", "output": "测试2输出"}},
    {{"input": "测试3输入", "output": "测试3输出"}},
    {{"input": "测试4输入", "output": "测试4输出"}},
    {{"input": "测试5输入", "output": "测试5输出"}}
  ],
  "hint_text": "一句不剧透代码的启发提示",
  "solution_intuition": "像 1v1 教练那样通俗易懂的思路拆解：1）如何融合几道源题；2）核心步骤；3）常见避坑点",
  "solution_code": "完整的 C++17 ACM 模式参考代码（使用 #include <bits/stdc++.h> 和 cin/cout，严禁使用 C++20 特性）"
}}
"""

    url = f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent?key={api_key}"
    payload = {
        "contents": [{"parts": [{"text": prompt}]}],
        "generationConfig": {
            "temperature": 0.7,
            "responseMimeType": "application/json",
        },
    }

    import os
    outbound = os.environ.get("HOT100_OUTBOUND_PROXY")
    proxies = {"http": outbound, "https": outbound} if outbound else None
    try:
        resp = requests.post(url, json=payload, timeout=60, proxies=proxies)
        if resp.status_code != 200:
            return False, f"Gemini API 返回错误 ({resp.status_code}): {resp.text[:300]}", None
        data = resp.json()
        text = data["candidates"][0]["content"]["parts"][0]["text"]
    except Exception as e:
        return False, f"请求 Gemini 失败：{e}", None

    # parse JSON robustly
    cleaned = text.strip()
    m = re.search(r"```(?:json)?\s*(\{.*\})\s*```", cleaned, re.S)
    if m:
        cleaned = m.group(1)
    try:
        obj = json.loads(cleaned)
    except Exception as e:
        return False, f"Gemini 返回格式无法解析为 JSON：{e}\n原文片段：{cleaned[:400]}", None

    judge_cases = obj.get("judge_cases") or obj.get("sample_cases") or []
    if not judge_cases:
        return False, "生成的题目缺少测试用例", None

    # Auto-verify generated solution_code using local g++!
    verify_res = None
    sol_code = obj.get("solution_code", "")
    if sol_code:
        verify_res = judge_submission(sol_code, judge_cases, obj.get("judge_mode", "exact"), timeout_sec=3.0)

    pid = f"AI-{int(time.time())}"
    seed_names = [p.get("title", p.get("id", "")) for p in seed_problems]
    verify_badge = ""
    if verify_res:
        if verify_res["verdict"] == "AC":
            verify_badge = f"\n\n> ✅ 本题 AI 参考标程已通过本地 `g++` 自动验题（{verify_res['passed_cases']}/{verify_res['total_cases']} AC）。"
        else:
            verify_badge = f"\n\n> ⚠️ 本地 `g++` 自动验题提示：{verify_res['verdict']}（{verify_res['passed_cases']}/{verify_res['total_cases']}），建议核对样例。"

    prob = {
        "id": pid,
        "lc_num": None,
        "order_idx": 900,
        "title": obj.get("title", "AI 综合演练题"),
        "category": "综合演练",
        "difficulty": obj.get("difficulty", "中等"),
        "source": "hybrid",
        "is_must_memorize": False,
        "statement": obj.get("statement", "") + f"\n\n*融合考点来源：{' + '.join(seed_names)}*" + verify_badge,
        "input_format": obj.get("input_format", ""),
        "output_format": obj.get("output_format", ""),
        "constraints_text": obj.get("constraints_text", ""),
        "sample_cases": obj.get("sample_cases", judge_cases[:2]),
        "judge_cases": judge_cases,
        "judge_mode": obj.get("judge_mode", "exact"),
        "starter_code": DEFAULT_STARTER,
        "hint_text": obj.get("hint_text", ""),
        "solution_intuition": obj.get("solution_intuition", ""),
        "solution_code": sol_code,
        "chat_history_note": "",
        "tags": ["AI综合"] + [p.get("category", "") for p in seed_problems if p.get("category")],
    }
    upsert_problem(prob)
    return True, "综合题生成并入库成功！", {"problem": prob, "verify": verify_res}
