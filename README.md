# HOT100 ACM Studio

面向大厂面试手搓场景的 **LeetCode HOT 100 全量 ACM 模式（完整 `cin`/`cout` 输入输出）** 本地桌面实战工作台。

## 核心特性
- **全量 100 道 HOT 100 ACM 化 + 2 道综合挑战题**：含明确 `stdin`/`stdout` 规范、链表/层序树/图反序列化格式、完整 C++17 标程与大白话避坑解析。
- **本地真实 `g++` 判题 + 大规模 OJ 压测**：支持基础边界测试 + 确定性大规模/对抗压测数据（真卡暴力 $O(n^2)$ TLE）+ 多模式 Special Judge（无序数组/排列/分组/浮点精度）。
- **盲抽实战与独立计时**：随机跨板块抽题，默认隐藏题号、难度、分类与解答。
- **3D 翻牌背题模式**：必背脑洞题精选、熟练度评分与间隔复习。
- **打卡热力图与代码溯源**：SQLite 本地记录每日刷题、耗时与每次提交的完整代码快照。
- **综合出题与自建题库**：支持录入自定义 ACM 题目，并可选配 Gemini API 融合已刷题目生成新题。

## 快速运行（Windows）
环境要求：Python 3.10+（已装 `flask`、`requests`）+ 本地 `g++`（C++17）。

```bash
# 直接运行
python app.py

# 编译原生 Windows 启动器 HOT100_ACM_Studio.exe（需 g++ 与 windres）
python scripts/build_exe.py
```

> 个人数据（数据库、提交历史、Gemini API Key、浏览器配置）均保存在 `user_data/`（已加入 `.gitignore`，不会上传到 GitHub）。
