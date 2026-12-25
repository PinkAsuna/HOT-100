# HOT100 ACM Studio

面向大厂面试手搓场景的 **LeetCode HOT 100 全量 ACM 模式（完整 `cin`/`cout` 输入输出）** 本地实战工作台。

## 功能亮点
- **100 道 HOT 100 完整 ACM 化 + 2 道综合挑战题**：每题含清晰 `stdin`/`stdout` 规范、链表/层序树/图反序列化格式、完整 C++17 标程与大白话避坑解析。
- **本地 `g++` 真编译判题 + 大规模 OJ 压测**：基础边界用例 + 每题 2 组大规模对抗压测（严格 1.0s 时限卡掉 $O(n^2)$ 暴力）+ 多模式 Special Judge（无序数组/排列/分组/浮点精度）。
- **盲抽实战与独立计时**：随机跨板块抽题，默认隐藏题号、难度、分类与解答。
- **3D 翻牌背题模式**：必背脑洞题精选、熟练度评分与间隔复习。
- **打卡热力图与代码溯源**：SQLite 本地记录每日刷题、耗时与每次提交的完整代码快照。
- **综合出题与自建题库**：支持录入自定义 ACM 题，并可选配 Gemini API 融合已刷题目生成原创综合题。

## 快速复现运行（Windows / macOS / Linux）

### 1. 环境准备
- **Python 3.10+**
- **g++（支持 C++17）**
  - Windows：推荐安装 [MSYS2](https://www.msys2.org/) 并运行 `pacman -S mingw-w64-ucrt-x86_64-gcc`，将 `bin` 加入 `PATH`（或在软件左下角「设置」中手动填写 `g++.exe` 路径）
  - macOS：`xcode-select --install`
  - Linux：`sudo apt install g++`

### 2. 克隆并启动
```bash
git clone https://github.com/PinkAsuna/HOT-100.git
cd HOT-100
pip install -r requirements.txt
python app.py
```

首次启动会自动初始化本地 SQLite 题库（102 题），Windows 下自动以独立应用窗口打开（也可加 `--browser` 在默认浏览器打开）。

### 3. 可选：编译 Windows 原生启动器（.exe）
```bash
python scripts/build_exe.py
```
生成轻量化原生 `HOT100_ACM_Studio.exe`（无黑框、可直接发送到桌面快捷方式）。

> 注：个人数据（SQLite 数据库、提交记录、压测缓存、Gemini API Key、浏览器配置）均保存在本地 `user_data/` 目录，已被 `.gitignore` 忽略。
