# HOT100 ACM Studio

A lightweight, local-first **ACM-mode (`cin` / `cout`) coding interview studio** built for **LeetCode HOT 100** — designed to bridge the gap between online function-signature practice and real technical interviews where full `main()` I/O, tree/list deserialization, and strict time limits are required.

---

## Features

- **Complete HOT 100 in ACM Mode (100 + 2 Hybrid Challenges)**  
  Every problem includes standardized `stdin` / `stdout` specifications (covering arrays, matrices, linked lists, level-order binary trees, graphs, and interactive command streams), verified C++17 reference solutions, and structured step-by-step notes.
- **Real Local C++17 Judge & Large-Scale OJ Stress Testing**  
  Compiles and executes submissions locally with `g++ -std=c++17 -O2`, running both edge-case suites and deterministic large-scale adversarial stress tests (`1.0s` per stress case to catch brute-force $O(n^2)$ TLEs), plus multi-mode Special Judge support (`exact`, unordered tokens/lines/lists, and floating-point `1e-5` tolerance).
- **Blind Contest Arena & Independent Timer**  
  Randomly draws cross-category problem sets with problem numbers, difficulty badges, category tags, and solutions hidden by default to simulate real online assessments.
- **3D Flashcard Review Mode**  
  Spaced-repetition flashcards for must-memorize patterns and tricky problems (`Space` to flip, `1/2/3` to rate mastery).
- **Activity Heatmap & Submission Traceability**  
  Local SQLite history tracks daily solves, streaks, timer duration, verdict breakdown, and full code snapshots for every submission.
- **Custom Problems & Optional Gemini Synthesis**  
  Add custom ACM interview problems with automatic local `g++` verification, or optionally configure a local Gemini API key to synthesize hybrid problems from selected HOT 100 topics.

---

## Quick Start

### Prerequisites
- **Python 3.10+**
- **g++ (C++17)**
  - **Windows**: Install [MSYS2](https://www.msys2.org/) (`pacman -S mingw-w64-ucrt-x86_64-gcc`) and add its `bin` folder to `PATH` (or configure the `g++.exe` path inside **Settings**).
  - **macOS**: `xcode-select --install`
  - **Linux**: `sudo apt install g++`

### Clone & Run
```bash
git clone https://github.com/PinkAsuna/HOT-100.git
cd HOT-100
pip install -r requirements.txt
python app.py
```

On first launch, the app automatically initializes the local SQLite database (`user_data/hot100_acm.db`) with all 102 problems and opens as a standalone desktop window (pass `--browser` to open in your default browser instead).

### Optional: Build Native Windows Launcher (`.exe`)
```bash
python scripts/build_exe.py
```
Compiles a lightweight native Win32 launcher (`HOT100_ACM_Studio.exe`, ~250 KB, zero console flash) that can be pinned to the Windows taskbar or sent to the Desktop as a shortcut.

---

## Project Structure

```text
HOT-100/
├── app.py                   # Fast desktop app launcher (standalone Chromium app window + local server)
├── backend/
│   ├── server.py            # Flask REST API
│   ├── db.py                # SQLite persistence & traceability queries
│   ├── judge.py             # Local g++ C++17 compiler, runner & Special Judge
│   ├── stress_gen.py        # Deterministic large-scale OJ stress test generators (all 102 problems)
│   ├── seed_loader.py       # Versioned problem bank loader
│   └── gemini_synth.py      # Optional Gemini hybrid problem synthesizer
├── data/                    # Verified HOT 100 ACM problem packs (JSON)
├── frontend/                # Zero-dependency SPA (smooth transitions, custom C++17 editor, 3D flashcards)
└── scripts/
    ├── build_exe.py         # Native Windows .exe launcher builder
    └── verify_all_problems.py # Automated g++ verification across the full problem bank
```

> **Privacy note**: All personal data (SQLite DB, submission history, stress-test cache, browser profile, and optional Gemini API key) is stored locally under `user_data/` and excluded via `.gitignore`.
