/* ============================================================
   HOT100 ACM Studio — App Controller, Spring Motion & Confetti
   ============================================================ */

(function () {
  const todayObj = new Date();
  const todayStr = `${todayObj.getFullYear()}-${String(todayObj.getMonth() + 1).padStart(2, '0')}-${String(todayObj.getDate()).padStart(2, '0')}`;

  const S = {
    stats: { hot100_total: 100, hot100_solved: 0, today_solved: 0, today_submissions: 0, current_streak: 0 },
    categories: [],
    settings: {},
    compiler: { available: false, version: '' },
    problems: [],
    blindMode: true,
    lang: 'zh',
    activeView: 'arena',
    contest: {
      drawn: [],
      shuffling: false,
      config: {
        count: 2,
        sourceMode: 'hot100',
        difficulties: [],
        only_unsolved: false,
        only_must_memorize: false,
      },
    },
    ws: {
      problemId: null,
      problem: null,
      leftTab: 'statement',
      consoleTab: 'custom',
      consoleExpanded: false,
      customInput: '',
      customResult: null,
      judgeResult: null,
      running: false,
      judging: false,
      timerSec: 0,
      timerRunning: false,
      timerHandle: null,
      timers: {},        // per-problem independent elapsed timer (preserved across A <-> B switches!)
      codeCache: {},     // per-problem instant code buffer across switches
      historyCache: {},  // per-problem Undo/Redo stacks preserved across tab/problem switches!
      splitRatio: Number(localStorage.getItem('hot100_split_ratio')) || 36,
      editor: null,
      code: '',
      fontSize: Number(localStorage.getItem('hot100_font_size')) || 14.5,
      forceRevealMeta: false,
      revealed: { hint: false, intuition: false, code: false, chat: false },
      draftTimer: null,
    },
    fc: {
      mode: 'must',
      category: '',
      shuffle: false,
      loading: false,
      cards: [],
      idx: 0,
      flipped: false,
      showHint: false,
      animClass: '',
    },
    bank: {
      search: '',
      source: 'all',
      filter: 'all',
      grouped: false,
    },
    cal: {
      summary: null,
      year: todayObj.getFullYear(),
      month: todayObj.getMonth(),
      selectedDate: todayStr,
      daySubs: [],
      loadingDay: false,
    },
    studio: {
      tab: 'ai',
      aiMode: 'today',
      selectedSeeds: [],
      seedSearch: '',
      requirement: '',
      generating: false,
      customCases: [
        { input: '', output: '' },
        { input: '', output: '' },
      ],
    },
  };

  window.APP_STATE = S;

  /* ---------------- API Helper ---------------- */
  async function api(url, opts = {}) {
    const res = await fetch(url, {
      headers: { 'Content-Type': 'application/json' },
      ...opts,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || data.message || `HTTP ${res.status}`);
    return data;
  }

  /* ---------------- Toast ---------------- */
  function toast(msg, type = 'info') {
    const root = document.getElementById('toast-root');
    const el = document.createElement('div');
    el.className = `toast ${type}`;
    el.textContent = msg;
    root.appendChild(el);
    setTimeout(() => {
      el.classList.add('out');
      setTimeout(() => el.remove(), 260);
    }, 2800);
  }

  /* ---------------- 60fps Canvas Confetti on AC ---------------- */
  function launchConfetti() {
    const canvas = document.getElementById('confetti-canvas');
    const ctx = canvas.getContext('2d');
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
    const colors = ['#6366f1', '#10b981', '#f59e0b', '#06b6d4', '#f43f5e', '#a78bfa'];
    const particles = [];
    for (let i = 0; i < 95; i++) {
      const angle = (Math.random() * Math.PI * 2);
      const speed = 4 + Math.random() * 10;
      particles.push({
        x: canvas.width * (0.35 + Math.random() * 0.3),
        y: canvas.height * 0.45,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 6,
        w: 6 + Math.random() * 6,
        h: 4 + Math.random() * 5,
        rot: Math.random() * Math.PI,
        vrot: (Math.random() - 0.5) * 0.25,
        color: colors[i % colors.length],
        life: 1,
      });
    }
    let frame = 0;
    function tick() {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      let alive = false;
      for (const p of particles) {
        p.x += p.vx;
        p.y += p.vy;
        p.vy += 0.24;
        p.vx *= 0.985;
        p.rot += p.vrot;
        p.life -= 0.013;
        if (p.life > 0) {
          alive = true;
          ctx.save();
          ctx.globalAlpha = Math.max(0, p.life);
          ctx.translate(p.x, p.y);
          ctx.rotate(p.rot);
          ctx.fillStyle = p.color;
          ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
          ctx.restore();
        }
      }
      frame++;
      if (alive && frame < 140) requestAnimationFrame(tick);
      else ctx.clearRect(0, 0, canvas.width, canvas.height);
    }
    requestAnimationFrame(tick);
  }

  /* ---------------- Sidebar Spring Pill & Status Sync ---------------- */
  function moveNavPill(viewName) {
    const items = Array.from(document.querySelectorAll('#nav-list .nav-item'));
    const pill = document.getElementById('nav-pill');
    const idx = items.findIndex(el => el.dataset.view === viewName);
    items.forEach((el, i) => el.classList.toggle('active', i === idx));
    if (idx >= 0 && pill) {
      const target = items[idx];
      pill.style.transform = `translateY(${target.offsetTop}px)`;
      pill.style.height = `${target.offsetHeight}px`;
    }
  }

  function syncSidebarMeta() {
    const t = window.I18N.t;
    document.querySelectorAll('[data-i18n]').forEach(el => {
      el.textContent = t(el.dataset.i18n);
    });
    const langBtn = document.getElementById('btn-lang');
    if (langBtn) {
      langBtn.textContent = S.lang === 'zh' ? 'EN' : '中';
      langBtn.title = t('btn_lang');
    }

    document.getElementById('sb-today-solved').textContent = S.stats.today_solved || 0;
    document.getElementById('sb-streak').textContent = S.stats.current_streak || 0;
    document.getElementById('sb-hot-solved').textContent = `${S.stats.hot100_solved || 0}/${S.stats.hot100_total || 100}`;
    document.getElementById('nav-bank-count').textContent = S.problems.length || 100;

    const badge = document.getElementById('badge-arena');
    if (S.contest.drawn.length > 0) {
      badge.style.display = 'inline-block';
      badge.textContent = S.contest.drawn.length;
    } else {
      badge.style.display = 'none';
    }

    const dot = document.getElementById('ws-timer-dot');
    dot.style.display = S.ws.timerRunning ? 'inline-block' : 'none';

    const compPill = document.getElementById('compiler-pill');
    compPill.className = `compiler-pill ${S.compiler.available ? 'ok' : 'err'}`;
    compPill.querySelector('.compiler-text').textContent = S.compiler.available ? t('gxx_ready') : t('gxx_missing');
    compPill.title = S.compiler.version || '';

    const blindCard = document.getElementById('global-blind-card');
    const blindSwitch = document.getElementById('global-blind-switch');
    blindSwitch.checked = S.blindMode;
    blindCard.classList.toggle('is-on', S.blindMode);
  }

  /* ---------------- Timer Engine ---------------- */
  function startTimer() {
    if (S.ws.timerHandle) clearInterval(S.ws.timerHandle);
    S.ws.timerRunning = true;
    S.ws.timerHandle = setInterval(() => {
      if (!S.ws.timerRunning) return;
      S.ws.timerSec++;
      if (S.ws.problemId) S.ws.timers[S.ws.problemId] = S.ws.timerSec;
      const disp = document.getElementById('ws-timer-display');
      if (disp) disp.textContent = Views.fmtSec(S.ws.timerSec);
    }, 1000);
    syncSidebarMeta();
  }

  function stopTimer() {
    S.ws.timerRunning = false;
    if (S.ws.timerHandle) {
      clearInterval(S.ws.timerHandle);
      S.ws.timerHandle = null;
    }
    syncSidebarMeta();
  }

  /* ---------------- Data Refresh ---------------- */
  async function refreshBootstrapAndProblems() {
    const [boot, plist] = await Promise.all([
      api('/api/bootstrap'),
      api('/api/problems'),
    ]);
    S.stats = boot.stats;
    S.categories = boot.categories;
    S.settings = boot.settings;
    S.compiler = boot.compiler;
    S.problems = plist.problems;

    // apply persisted theme & language
    const theme = S.settings.theme || 'light';
    S.lang = S.settings.lang === 'en' ? 'en' : 'zh';
    document.documentElement.setAttribute('data-theme', theme);
    document.getElementById('btn-theme').textContent = theme === 'dark' ? '☾' : '☀';

    syncSidebarMeta();
  }

  /* ---------------- Smooth Overlapping Directional View Switcher ---------------- */
  const NAV_ORDER = ['arena', 'workspace', 'flashcards', 'bank', 'calendar', 'studio'];

  async function switchView(viewName, opts = {}) {
    const prevView = S.activeView;
    const isSame = prevView === viewName && !opts.force;
    const prevIdx = NAV_ORDER.indexOf(prevView);
    const nextIdx = NAV_ORDER.indexOf(viewName);
    const dir = nextIdx >= prevIdx ? 1 : -1;

    S.activeView = viewName;
    moveNavPill(viewName);

    const stage = document.querySelector('.main-stage');
    const root = document.getElementById('view-root');

    // Create overlapping ghost layer of the outgoing view BEFORE async/render so exit & enter glide together
    let ghost = null;
    if (!isSame && stage && root.firstElementChild) {
      stage.querySelectorAll('.view-ghost').forEach(el => el.remove());
      ghost = document.createElement('div');
      ghost.className = 'view-ghost';
      const clone = root.firstElementChild.cloneNode(true);
      clone.style.marginTop = `-${root.scrollTop}px`;
      ghost.appendChild(clone);
      stage.appendChild(ghost);
      // Kick off smooth GPU exit
      requestAnimationFrame(() => {
        ghost.style.opacity = '0';
        ghost.style.transform = `translateY(${-dir * 16}px) scale(0.992)`;
      });
      setTimeout(() => { if (ghost && ghost.parentNode) ghost.remove(); }, 260);
    }

    root.classList.toggle('no-scroll', viewName === 'workspace');
    root.scrollTop = 0;

    // Render immediately (for flashcards/calendar, show smooth shell right away while async refreshes)
    renderActiveView();

    if (!isSame) {
      root.classList.remove('view-enter-down', 'view-enter-up');
      void root.offsetWidth;
      root.classList.add(dir >= 0 ? 'view-enter-down' : 'view-enter-up');
    }

    if (viewName === 'flashcards' && (S.fc.cards.length === 0 || opts.reload)) {
      await loadFlashcards();
    }
    if (viewName === 'calendar') {
      await loadCalendarData();
      if (S.activeView === 'calendar') renderActiveView();
    }
  }

  function renderActiveView() {
    const root = document.getElementById('view-root');
    if (S.activeView === 'arena') {
      Views.renderArena(root, S);
      bindArenaEvents(root);
    } else if (S.activeView === 'workspace') {
      Views.renderWorkspace(root, S);
      bindWorkspaceEvents(root);
    } else if (S.activeView === 'flashcards') {
      Views.renderFlashcards(root, S);
      bindFlashcardEvents(root);
    } else if (S.activeView === 'bank') {
      Views.renderBank(root, S);
      bindBankEvents(root);
    } else if (S.activeView === 'calendar') {
      Views.renderCalendar(root, S);
      bindCalendarEvents(root);
    } else if (S.activeView === 'studio') {
      Views.renderStudio(root, S);
      bindStudioEvents(root);
    }
    syncSidebarMeta();
  }

  /* ---------------- Open Problem in Workspace ---------------- */
  async function openProblem(pid, opts = {}) {
    // Save outgoing problem's live timer, code & undo stack BEFORE switching!
    if (S.ws.problemId) {
      S.ws.timers[S.ws.problemId] = S.ws.timerSec;
      S.ws.codeCache[S.ws.problemId] = S.ws.code;
      if (S.ws.editor) {
        S.ws.historyCache[S.ws.problemId] = {
          undo: S.ws.editor.undoStack,
          redo: S.ws.editor.redoStack,
        };
      }
      persistDraft(false);
    }

    try {
      const data = await api(`/api/problems/${encodeURIComponent(pid)}`);
      const prob = data.problem;
      S.ws.problemId = pid;
      S.ws.problem = prob;
      S.ws.leftTab = opts.leftTab || 'statement';
      S.ws.consoleTab = 'custom';
      S.ws.customResult = null;
      S.ws.judgeResult = null;
      S.ws.forceRevealMeta = false;
      S.ws.revealed = { hint: false, intuition: false, code: false, chat: false };
      S.ws.code =
        opts.overrideCode != null
          ? opts.overrideCode
          : (S.ws.codeCache[pid] != null ? S.ws.codeCache[pid] : (prob.draft_code || prob.starter_code || ACM_SNIPPETS.base));
      S.ws.customInput = (prob.sample_cases && prob.sample_cases[0] && prob.sample_cases[0].input) || '';
      // Restore this problem's own accumulated timer instead of resetting to 0!
      S.ws.timerSec = opts.resetTimer ? 0 : (S.ws.timers[pid] || 0);
      S.ws.timers[pid] = S.ws.timerSec;
      startTimer();
      await switchView('workspace');
    } catch (e) {
      toast('打开题目失败：' + e.message, 'err');
    }
  }

  /* ---------------- Blind Draw Action ---------------- */
  async function triggerDraw(overrideCfg = null) {
    if (overrideCfg) Object.assign(S.contest.config, overrideCfg);
    const cfg = S.contest.config;
    S.contest.shuffling = true;
    renderActiveView();

    const sources = cfg.sourceMode === 'all' ? [] : [cfg.sourceMode];
    try {
      const [res] = await Promise.all([
        api('/api/draw', {
          method: 'POST',
          body: JSON.stringify({
            count: cfg.count,
            sources,
            difficulties: cfg.difficulties,
            only_unsolved: cfg.only_unsolved,
            only_must_memorize: cfg.only_must_memorize,
          }),
        }),
        new Promise(r => setTimeout(r, 520)), // crisp tactile shuffle feel
      ]);
      S.contest.drawn = res.drawn || [];
      // Fresh blind draw resets timers only for the newly dealt round
      for (const d of S.contest.drawn) delete S.ws.timers[d.id];
      S.contest.shuffling = false;
      renderActiveView();
      toast(`已抽 ${S.contest.drawn.length} 题`, 'ok');
    } catch (e) {
      S.contest.shuffling = false;
      renderActiveView();
      toast(e.message, 'err');
    }
  }

  /* ---------------- Event Bindings: ARENA ---------------- */
  function bindArenaEvents(root) {
    root.querySelectorAll('[data-draw-count]').forEach(btn => {
      btn.onclick = () => { S.contest.config.count = Number(btn.dataset.drawCount); renderActiveView(); };
    });
    root.querySelectorAll('[data-draw-src]').forEach(btn => {
      btn.onclick = () => { S.contest.config.sourceMode = btn.dataset.drawSrc; renderActiveView(); };
    });
    root.querySelectorAll('[data-draw-diff]').forEach(btn => {
      btn.onclick = () => {
        const d = btn.dataset.drawDiff;
        const arr = S.contest.config.difficulties;
        const idx = arr.indexOf(d);
        if (idx >= 0) arr.splice(idx, 1); else arr.push(d);
        renderActiveView();
      };
    });
    const un = root.querySelector('#chip-only-unsolved');
    if (un) un.onclick = () => { S.contest.config.only_unsolved = !S.contest.config.only_unsolved; renderActiveView(); };
    const mu = root.querySelector('#chip-only-must');
    if (mu) mu.onclick = () => { S.contest.config.only_must_memorize = !S.contest.config.only_must_memorize; renderActiveView(); };

    const btnDraw = root.querySelector('#btn-draw-now');
    if (btnDraw) btnDraw.onclick = () => triggerDraw();
    const btnQuick = root.querySelector('#btn-arena-quick-draw');
    if (btnQuick) btnQuick.onclick = () => triggerDraw();
    const btnRedeal = root.querySelector('#btn-arena-redeal');
    if (btnRedeal) btnRedeal.onclick = () => triggerDraw();
    const btnDaily2 = root.querySelector('#btn-draw-daily2');
    if (btnDaily2) btnDaily2.onclick = () => triggerDraw({ count: 2, sourceMode: 'hot100', difficulties: ['中等'], only_must_memorize: false });
    const btnMock3 = root.querySelector('#btn-draw-mock3');
    if (btnMock3) btnMock3.onclick = () => triggerDraw({ count: 3, sourceMode: 'all', difficulties: [], only_must_memorize: false });
    const btnFirst = root.querySelector('#btn-arena-start-first');
    if (btnFirst) btnFirst.onclick = () => { if (S.contest.drawn[0]) openProblem(S.contest.drawn[0].id); };

    const btnRecite = root.querySelector('#btn-jump-recite');
    if (btnRecite) btnRecite.onclick = () => switchView('flashcards');
    const btnAi = root.querySelector('#btn-jump-ai');
    if (btnAi) btnAi.onclick = () => { S.studio.tab = 'ai'; switchView('studio'); };

    root.querySelectorAll('[data-open-contest]').forEach(card => {
      card.onclick = () => {
        const item = S.contest.drawn[Number(card.dataset.openContest)];
        if (item) openProblem(item.id);
      };
    });
  }

  /* ---------------- Event Bindings: WORKSPACE ---------------- */
  function bindWorkspaceEvents(root) {
    root.querySelectorAll('[data-go-view]').forEach(b => {
      b.onclick = () => switchView(b.dataset.goView);
    });
    if (!S.ws.problem) return;

    // Mount C++ Editor
    const mount = root.querySelector('#cpp-editor-mount');
    if (mount) {
      const editor = new CppEditor(mount, {
        fontSize: S.ws.fontSize,
        onChange: (val) => {
          S.ws.code = val;
          const ds = document.getElementById('draft-status');
          if (ds) ds.textContent = '编辑中...';
          clearTimeout(S.ws.draftTimer);
          S.ws.draftTimer = setTimeout(() => persistDraft(false), 900);
        },
        onRun: () => runCustomCode(),
        onSubmit: () => submitToJudge(),
        onSave: () => persistDraft(true),
      });
      editor.setValue(S.ws.code);
      const savedHist = S.ws.historyCache[S.ws.problemId];
      if (savedHist) {
        editor.undoStack = savedHist.undo;
        editor.redoStack = savedHist.redo;
      }
      S.ws.editor = editor;
      // Keep live reference updated in cache so re-renders inside workspace keep undo stack!
      S.ws.historyCache[S.ws.problemId] = {
        get undo() { return editor.undoStack; },
        get redo() { return editor.redoStack; },
      };
    }

    // Contest switcher
    root.querySelectorAll('[data-switch-contest]').forEach(btn => {
      btn.onclick = () => {
        const item = S.contest.drawn[Number(btn.dataset.switchContest)];
        if (item && item.id !== S.ws.problemId) openProblem(item.id);
      };
    });

    // Timer controls (pure in-place toggle — never touches left pane, editor, or console!)
    const tToggle = root.querySelector('#btn-timer-toggle');
    if (tToggle) tToggle.onclick = () => {
      if (S.ws.timerRunning) stopTimer(); else startTimer();
      const box = document.getElementById('ws-timer-box');
      if (box) box.classList.toggle('running', S.ws.timerRunning);
      tToggle.textContent = S.ws.timerRunning ? '⏸' : '▶';
    };
    const tReset = root.querySelector('#btn-timer-reset');
    if (tReset) tReset.onclick = () => {
      S.ws.timerSec = 0;
      if (S.ws.problemId) S.ws.timers[S.ws.problemId] = 0;
      const disp = document.getElementById('ws-timer-display');
      if (disp) disp.textContent = '00:00';
      toast('计时器已重置');
    };

    // Jump to flashcard for this exact problem
    const toFc = root.querySelector('#btn-ws-to-fc');
    if (toFc) toFc.onclick = async () => {
      S.fc.mode = 'all';
      S.fc.category = '';
      await loadFlashcards();
      const idx = S.fc.cards.findIndex(c => c.id === S.ws.problemId);
      if (idx >= 0) S.fc.idx = idx;
      S.fc.flipped = false;
      switchView('flashcards');
    };

    // Left tabs -> ONLY updates left pane (NEVER touches right editor or bottom console!)
    root.querySelectorAll('[data-ws-ltab]').forEach(btn => {
      btn.onclick = () => {
        if (S.ws.leftTab === btn.dataset.wsLtab) return;
        S.ws.leftTab = btn.dataset.wsLtab;
        updateWorkspaceLeftPane(true);
      };
    });

    bindWorkspaceLeftBodyEvents(root);

    // Snippets & font
    root.querySelectorAll('[data-snippet]').forEach(btn => {
      btn.onclick = () => {
        const key = btn.dataset.snippet;
        if (ACM_SNIPPETS[key]) {
          S.ws.code = ACM_SNIPPETS[key];
          if (S.ws.editor) S.ws.editor.setValue(S.ws.code, true);
          toast(`已插入「${btn.textContent}」模板`, 'ok');
        }
      };
    });
    const fDec = root.querySelector('#btn-font-dec');
    if (fDec) fDec.onclick = () => {
      S.ws.fontSize = Math.max(11, S.ws.fontSize - 1);
      localStorage.setItem('hot100_font_size', String(S.ws.fontSize));
      if (S.ws.editor) S.ws.editor.setFontSize(S.ws.fontSize);
    };
    const fInc = root.querySelector('#btn-font-inc');
    if (fInc) fInc.onclick = () => {
      S.ws.fontSize = Math.min(22, S.ws.fontSize + 1);
      localStorage.setItem('hot100_font_size', String(S.ws.fontSize));
      if (S.ws.editor) S.ws.editor.setFontSize(S.ws.fontSize);
    };

    // Console controls -> ONLY updates bottom-right console (NEVER touches left pane or editor!)
    root.querySelectorAll('[data-ws-ctab]').forEach(btn => {
      btn.onclick = () => {
        if (S.ws.consoleTab === btn.dataset.wsCtab) return;
        S.ws.consoleTab = btn.dataset.wsCtab;
        updateWorkspaceConsolePane(true);
      };
    });
    const expBtn = root.querySelector('#btn-console-expand');
    if (expBtn) expBtn.onclick = () => {
      S.ws.consoleExpanded = !S.ws.consoleExpanded;
      const con = document.getElementById('ws-console');
      if (con) con.classList.toggle('expanded', S.ws.consoleExpanded);
      expBtn.textContent = S.ws.consoleExpanded ? window.I18N.t('btn_collapse') : window.I18N.t('btn_expand');
    };
    bindWorkspaceConsoleBodyEvents(root);

    const runBtn = root.querySelector('#btn-run-custom');
    if (runBtn) runBtn.onclick = () => runCustomCode();
    const subBtn = root.querySelector('#btn-submit-judge');
    if (subBtn) subBtn.onclick = () => submitToJudge();

    // Resizable Split Pane
    const resizer = root.querySelector('#ws-resizer');
    const split = root.querySelector('#ws-split');
    const leftPane = root.querySelector('#ws-pane-left');
    if (resizer && split && leftPane) {
      resizer.onmousedown = (e) => {
        e.preventDefault();
        resizer.classList.add('dragging');
        const onMove = (ev) => {
          const rect = split.getBoundingClientRect();
          const pct = Math.max(24, Math.min(64, ((ev.clientX - rect.left) / rect.width) * 100));
          S.ws.splitRatio = pct;
          leftPane.style.width = pct + '%';
          localStorage.setItem('hot100_split_ratio', String(Math.round(pct)));
        };
        const onUp = () => {
          resizer.classList.remove('dragging');
          window.removeEventListener('mousemove', onMove);
          window.removeEventListener('mouseup', onUp);
        };
        window.addEventListener('mousemove', onMove);
        window.addEventListener('mouseup', onUp);
      };
    }
  }

  function bindWorkspaceLeftBodyEvents(container) {
    if (!container) return;
    const peek = container.querySelector('#btn-ws-peek-meta');
    if (peek) peek.onclick = () => {
      S.ws.forceRevealMeta = true;
      const titleEl = document.getElementById('ws-title-text');
      if (titleEl && S.ws.problem) {
        const txt = Views.displayTitle(S.ws.problem, false);
        titleEl.textContent = txt;
        titleEl.title = txt;
      }
      updateWorkspaceLeftPane(false);
    };

    container.querySelectorAll('[data-fill-sample]').forEach(btn => {
      btn.onclick = () => {
        const sc = (S.ws.problem.sample_cases || [])[Number(btn.dataset.fillSample)];
        if (!sc) return;
        S.ws.customInput = sc.input || '';
        S.ws.consoleTab = 'custom';
        updateWorkspaceConsolePane(true);
        toast('已填入样例输入', 'ok');
      };
    });
    container.querySelectorAll('[data-copy-sample]').forEach(btn => {
      btn.onclick = () => {
        const sc = (S.ws.problem.sample_cases || [])[Number(btn.dataset.copySample)];
        if (sc) { navigator.clipboard.writeText(sc.input || ''); toast(window.I18N.t('toast_copied'), 'ok'); }
      };
    });
    container.querySelectorAll('[data-toggle-reveal]').forEach(btn => {
      btn.onclick = () => {
        const k = btn.dataset.toggleReveal;
        S.ws.revealed[k] = !S.ws.revealed[k];
        btn.closest('.reveal-card').classList.toggle('open', S.ws.revealed[k]);
      };
    });
    const btnCopySol = container.querySelector('#btn-copy-sol');
    if (btnCopySol) btnCopySol.onclick = () => {
      navigator.clipboard.writeText(S.ws.problem.solution_code || '');
      toast(window.I18N.t('toast_copied'), 'ok');
    };
    const btnLoadSol = container.querySelector('#btn-load-sol');
    if (btnLoadSol) btnLoadSol.onclick = () => {
      S.ws.code = S.ws.problem.solution_code || '';
      if (S.ws.editor) S.ws.editor.setValue(S.ws.code, true);
      toast('已载入编辑器', 'ok');
    };
    container.querySelectorAll('[data-inspect-sub-ws]').forEach(el => {
      el.onclick = () => {
        const sid = Number(el.dataset.inspectSubWs);
        const sub = (S.ws.problem.submissions || []).find(s => s.id === sid);
        if (sub) openSubmissionModal(sub, S.ws.problem);
      };
    });
  }

  function bindWorkspaceConsoleBodyEvents(container) {
    if (!container) return;
    const stdinEl = container.querySelector('#ws-custom-stdin');
    if (stdinEl) stdinEl.oninput = () => { S.ws.customInput = stdinEl.value; };
  }

  function updateWorkspaceLeftPane(animate = true) {
    const body = document.getElementById('ws-left-body');
    if (!body) return;
    document.querySelectorAll('[data-ws-ltab]').forEach(b => {
      b.classList.toggle('active', b.dataset.wsLtab === S.ws.leftTab);
    });
    const histBtn = document.getElementById('ws-tab-history-btn');
    if (histBtn && S.ws.problem) {
      histBtn.textContent = `${window.I18N.t('ws_tab_hist')} (${(S.ws.problem.submissions || []).length})`;
    }
    body.innerHTML = Views.buildWorkspaceLeftHtml(S);
    body.scrollTop = 0;
    if (animate) {
      body.classList.remove('pane-swap-in');
      void body.offsetWidth;
      body.classList.add('pane-swap-in');
    }
    bindWorkspaceLeftBodyEvents(body);
  }

  function updateWorkspaceConsolePane(animate = false) {
    const body = document.getElementById('ws-console-body');
    if (!body) return;
    document.querySelectorAll('[data-ws-ctab]').forEach(b => {
      const isAct = b.dataset.wsCtab === S.ws.consoleTab;
      b.classList.toggle('btn-primary', isAct);
      b.classList.toggle('btn-ghost', !isAct);
    });
    const busy = S.ws.running || S.ws.judging;
    const runBtn = document.getElementById('btn-run-custom');
    const subBtn = document.getElementById('btn-submit-judge');
    if (runBtn) runBtn.disabled = busy;
    if (subBtn) subBtn.disabled = busy;

    body.innerHTML = Views.buildWorkspaceConsoleHtml(S);
    if (animate) {
      body.classList.remove('pane-swap-in');
      void body.offsetWidth;
      body.classList.add('pane-swap-in');
    }
    bindWorkspaceConsoleBodyEvents(body);
  }

  async function persistDraft(notify = false) {
    if (!S.ws.problemId) return;
    try {
      await api(`/api/draft/${encodeURIComponent(S.ws.problemId)}`, {
        method: 'POST',
        body: JSON.stringify({ code: S.ws.code }),
      });
      const ds = document.getElementById('draft-status');
      if (ds) ds.textContent = '✓ 已自动保存';
      if (notify) toast('草稿已保存', 'ok');
    } catch (_) {}
  }

  async function runCustomCode() {
    if (S.ws.running || S.ws.judging) return;
    S.ws.running = true;
    S.ws.consoleTab = 'custom';
    updateWorkspaceConsolePane(false);
    try {
      const res = await api('/api/run', {
        method: 'POST',
        body: JSON.stringify({ code: S.ws.code, stdin: S.ws.customInput, problem_id: S.ws.problemId }),
      });
      S.ws.customResult = res;
    } catch (e) {
      S.ws.customResult = { verdict: 'CE', compile_error: e.message };
    } finally {
      S.ws.running = false;
      updateWorkspaceConsolePane(false);
    }
  }

  async function submitToJudge() {
    if (S.ws.running || S.ws.judging || !S.ws.problemId) return;
    S.ws.judging = true;
    S.ws.consoleTab = 'judge';
    updateWorkspaceConsolePane(false);
    try {
      const res = await api('/api/submit', {
        method: 'POST',
        body: JSON.stringify({
          problem_id: S.ws.problemId,
          code: S.ws.code,
          elapsed_sec: S.ws.timerSec,
          blind_mode: S.blindMode,
        }),
      });
      S.ws.judgeResult = res;
      if (res.judge && res.judge.verdict === 'AC') {
        stopTimer();
        const box = document.getElementById('ws-timer-box');
        if (box) box.classList.remove('running');
        const tBtn = document.getElementById('btn-timer-toggle');
        if (tBtn) tBtn.textContent = '▶';
        launchConfetti();
        toast(`Accepted (${res.judge.passed_cases}/${res.judge.total_cases})`, 'ok');
      } else {
        toast(`${res.judge ? res.judge.verdict : '未通过'}`, 'err');
      }
      const [det] = await Promise.all([
        api(`/api/problems/${encodeURIComponent(S.ws.problemId)}`),
        refreshBootstrapAndProblems(),
      ]);
      S.ws.problem = det.problem;
      // Update only history tab count (and left body if viewing history) + contest AC pill without touching editor!
      const histBtn = document.getElementById('ws-tab-history-btn');
      if (histBtn) histBtn.textContent = `${window.I18N.t('ws_tab_hist')} (${(S.ws.problem.submissions || []).length})`;
      if (S.ws.leftTab === 'history') updateWorkspaceLeftPane(false);
      document.querySelectorAll('[data-switch-contest]').forEach(btn => {
        const item = S.contest.drawn[Number(btn.dataset.switchContest)];
        const fresh = item && S.problems.find(x => x.id === item.id);
        if (fresh && fresh.solved) {
          btn.classList.add('done');
          if (!btn.textContent.includes('✓')) btn.textContent = btn.textContent.trim() + ' ✓';
        }
      });
    } catch (e) {
      toast('提交判题出错：' + e.message, 'err');
    } finally {
      S.ws.judging = false;
      updateWorkspaceConsolePane(false);
    }
  }

  /* ---------------- FLASHCARDS ---------------- */
  async function loadFlashcards() {
    S.fc.loading = true;
    if (S.activeView === 'flashcards') renderActiveView();
    try {
      const params = new URLSearchParams({
        mode: S.fc.mode,
        category: S.fc.category,
        shuffle: S.fc.shuffle ? '1' : '0',
      });
      const res = await api(`/api/flashcards?${params.toString()}`);
      S.fc.cards = res.cards || [];
      S.fc.idx = 0;
      S.fc.flipped = false;
      S.fc.showHint = false;
    } catch (e) {
      toast('加载背题卡失败：' + e.message, 'err');
    } finally {
      S.fc.loading = false;
      if (S.activeView === 'flashcards') renderActiveView();
    }
  }

  function advanceFlashcard(delta, slideClass) {
    if (!S.fc.cards.length) return;
    const cardEl = document.getElementById('fc-flip-card');
    if (cardEl && slideClass) {
      cardEl.classList.add(slideClass);
      setTimeout(() => {
        S.fc.idx = (S.fc.idx + delta + S.fc.cards.length) % S.fc.cards.length;
        S.fc.flipped = false;
        S.fc.showHint = false;
        S.fc.animClass = 'slide-in';
        renderActiveView();
        setTimeout(() => { S.fc.animClass = ''; }, 420);
      }, 210);
    } else {
      S.fc.idx = (S.fc.idx + delta + S.fc.cards.length) % S.fc.cards.length;
      S.fc.flipped = false;
      S.fc.showHint = false;
      renderActiveView();
    }
  }

  async function rateCurrentFlashcard(mastery) {
    const card = S.fc.cards[S.fc.idx];
    if (!card) return;
    try {
      const res = await api(`/api/flashcards/${encodeURIComponent(card.id)}/rate`, {
        method: 'POST',
        body: JSON.stringify({ mastery }),
      });
      card.mastery = res.flashcard.mastery;
      card.review_count = res.flashcard.review_count;
      const pRef = S.problems.find(x => x.id === card.id);
      if (pRef) pRef.mastery = card.mastery;
      const label = mastery === 3 ? '⚡ 已标记秒杀！' : mastery === 2 ? '🟡 已标记模糊，3 天后提醒' : '🔴 已标记生疏，明天重点复习';
      toast(label, mastery === 3 ? 'ok' : 'info');
      advanceFlashcard(1, mastery === 3 ? 'slide-out-right' : 'slide-out-left');
    } catch (e) {
      toast(e.message, 'err');
    }
  }

  function bindFlashcardEvents(root) {
    root.querySelectorAll('[data-fc-mode]').forEach(btn => {
      btn.onclick = () => { S.fc.mode = btn.dataset.fcMode; loadFlashcards(); };
    });
    const shuf = root.querySelector('#btn-fc-shuffle');
    if (shuf) shuf.onclick = () => { S.fc.shuffle = !S.fc.shuffle; loadFlashcards(); };
    const catSel = root.querySelector('#fc-cat-select');
    if (catSel) catSel.onchange = () => { S.fc.category = catSel.value; loadFlashcards(); };

    const flipCard = root.querySelector('#fc-flip-card');
    if (flipCard) {
      flipCard.onclick = (e) => {
        if (e.target.closest('button') || e.target.closest('pre')) return;
        S.fc.flipped = !S.fc.flipped;
        flipCard.classList.toggle('is-flipped', S.fc.flipped);
      };
    }
    const hintBtn = root.querySelector('#btn-fc-hint');
    if (hintBtn) hintBtn.onclick = (e) => { e.stopPropagation(); S.fc.showHint = !S.fc.showHint; renderActiveView(); };
    const backBtn = root.querySelector('#btn-fc-flip-back');
    if (backBtn) backBtn.onclick = (e) => { e.stopPropagation(); S.fc.flipped = false; flipCard.classList.remove('is-flipped'); };
    const pracBtn = root.querySelector('#btn-fc-practice');
    if (pracBtn) pracBtn.onclick = (e) => {
      e.stopPropagation();
      const card = S.fc.cards[S.fc.idx];
      if (card) openProblem(card.id);
    };

    const prev = root.querySelector('#btn-fc-prev');
    if (prev) prev.onclick = () => advanceFlashcard(-1, 'slide-out-right');
    const next = root.querySelector('#btn-fc-next');
    if (next) next.onclick = () => advanceFlashcard(1, 'slide-out-left');
    root.querySelectorAll('[data-fc-rate]').forEach(btn => {
      btn.onclick = () => rateCurrentFlashcard(Number(btn.dataset.fcRate));
    });
  }

  /* ---------------- BANK ---------------- */
  function partialBankRefresh(root) {
    S._partialBankUpdate = true;
    Views.renderBank(root, S);
    S._partialBankUpdate = false;
    bindBankRowEvents(root);
  }

  function bindBankRowEvents(root) {
    root.querySelectorAll('[data-open-problem]').forEach(el => {
      el.onclick = (e) => {
        if (e.target.closest('[data-del-problem]')) return;
        openProblem(el.dataset.openProblem);
      };
    });
    root.querySelectorAll('[data-del-problem]').forEach(btn => {
      btn.onclick = async (e) => {
        e.stopPropagation();
        if (!confirm('确定删除这道自定义/综合题及其提交记录吗？')) return;
        try {
          await api(`/api/custom_problems/${encodeURIComponent(btn.dataset.delProblem)}`, { method: 'DELETE' });
          await refreshBootstrapAndProblems();
          partialBankRefresh(root);
          toast('已删除', 'ok');
        } catch (err) { toast(err.message, 'err'); }
      };
    });
  }

  function bindBankEvents(root) {
    const search = root.querySelector('#bank-search');
    if (search) {
      search.oninput = () => {
        S.bank.search = search.value;
        partialBankRefresh(root);
      };
    }
    root.querySelectorAll('[data-bank-src]').forEach(b => {
      b.onclick = () => { S.bank.source = b.dataset.bankSrc; partialBankRefresh(root); };
    });
    root.querySelectorAll('[data-bank-flt]').forEach(b => {
      b.onclick = () => { S.bank.filter = b.dataset.bankFlt; partialBankRefresh(root); };
    });
    const grp = root.querySelector('#btn-bank-group');
    if (grp) grp.onclick = () => {
      if (S.blindMode) {
        S.blindMode = false;
        S.bank.grouped = true;
        syncSidebarMeta();
        toast('已关闭盲刷隐藏，按分类显示');
      } else {
        S.bank.grouped = !S.bank.grouped;
      }
      partialBankRefresh(root);
    };
    bindBankRowEvents(root);
  }

  /* ---------------- CALENDAR & TRACEABILITY ---------------- */
  async function loadCalendarData() {
    try {
      S.cal.loadingDay = true;
      const [sum, day] = await Promise.all([
        api('/api/calendar'),
        api(`/api/calendar/${encodeURIComponent(S.cal.selectedDate)}`),
      ]);
      S.cal.summary = sum;
      S.cal.daySubs = day.submissions || [];
    } catch (e) {
      toast('加载日历失败：' + e.message, 'err');
    } finally {
      S.cal.loadingDay = false;
    }
  }

  async function selectCalendarDay(ds) {
    S.cal.selectedDate = ds;
    S.cal.loadingDay = true;
    renderActiveView();
    try {
      const res = await api(`/api/calendar/${encodeURIComponent(ds)}`);
      S.cal.daySubs = res.submissions || [];
    } catch (_) {
      S.cal.daySubs = [];
    } finally {
      S.cal.loadingDay = false;
      renderActiveView();
    }
  }

  function bindCalendarEvents(root) {
    root.querySelectorAll('[data-cal-day]').forEach(el => {
      el.onclick = () => selectCalendarDay(el.dataset.calDay);
    });
    const prev = root.querySelector('#btn-cal-prev');
    if (prev) prev.onclick = () => {
      S.cal.month--;
      if (S.cal.month < 0) { S.cal.month = 11; S.cal.year--; }
      renderActiveView();
      const grid = document.querySelector('.month-days');
      if (grid) grid.classList.add('cal-slide-prev');
    };
    const next = root.querySelector('#btn-cal-next');
    if (next) next.onclick = () => {
      S.cal.month++;
      if (S.cal.month > 11) { S.cal.month = 0; S.cal.year++; }
      renderActiveView();
      const grid = document.querySelector('.month-days');
      if (grid) grid.classList.add('cal-slide-next');
    };
    root.querySelectorAll('[data-open-problem]').forEach(btn => {
      btn.onclick = (e) => { e.stopPropagation(); openProblem(btn.dataset.openProblem); };
    });
    root.querySelectorAll('[data-inspect-sub-cal]').forEach(el => {
      el.onclick = (e) => {
        if (e.target.closest('[data-open-problem]')) return;
        const sid = Number(el.dataset.inspectSubCal);
        const sub = S.cal.daySubs.find(s => s.id === sid);
        if (sub) openSubmissionModal(sub, sub);
      };
    });
  }

  /* ---------------- STUDIO (AI SYNTHESIS + CUSTOM) ---------------- */
  function bindStudioEvents(root) {
    root.querySelectorAll('[data-studio-tab]').forEach(b => {
      b.onclick = () => { S.studio.tab = b.dataset.studioTab; renderActiveView(); };
    });
    root.querySelectorAll('[data-ai-mode]').forEach(b => {
      b.onclick = () => { S.studio.aiMode = b.dataset.aiMode; renderActiveView(); };
    });
    const sBtn = root.querySelector('#btn-studio-open-settings');
    if (sBtn) sBtn.onclick = () => openSettingsModal();

    const seedSearch = root.querySelector('#ai-seed-search');
    if (seedSearch) {
      seedSearch.oninput = () => {
        S.studio.seedSearch = seedSearch.value;
        const pos = seedSearch.selectionStart;
        renderActiveView();
        const el = document.getElementById('ai-seed-search');
        if (el) { el.focus(); el.setSelectionRange(pos, pos); }
      };
    }
    root.querySelectorAll('[data-toggle-seed]').forEach(btn => {
      btn.onclick = () => {
        const id = btn.dataset.toggleSeed;
        const arr = S.studio.selectedSeeds;
        const idx = arr.indexOf(id);
        if (idx >= 0) arr.splice(idx, 1);
        else if (arr.length < 3) arr.push(id);
        else toast('最多勾选 3 道源题目进行融合', 'info');
        renderActiveView();
      };
    });
    const reqInput = root.querySelector('#ai-req-input');
    if (reqInput) reqInput.oninput = () => { S.studio.requirement = reqInput.value; };

    const genBtn = root.querySelector('#btn-ai-generate');
    if (genBtn) genBtn.onclick = async () => {
      S.studio.generating = true;
      renderActiveView();
      try {
        const res = await api('/api/ai/synthesize', {
          method: 'POST',
          body: JSON.stringify({
            use_today: S.studio.aiMode === 'today',
            problem_ids: S.studio.aiMode === 'manual' ? S.studio.selectedSeeds : [],
            requirement: S.studio.requirement,
          }),
        });
        await refreshBootstrapAndProblems();
        toast('✨ 新综合题生成并入库成功！', 'ok');
        if (res.data && res.data.problem) {
          openProblem(res.data.problem.id);
        }
      } catch (e) {
        toast(e.message, 'err');
      } finally {
        S.studio.generating = false;
        if (S.activeView === 'studio') renderActiveView();
      }
    };

    // Custom problem builder
    const addCase = root.querySelector('#btn-cp-add-case');
    if (addCase) addCase.onclick = () => {
      syncCustomCasesFromDOM(root);
      S.studio.customCases.push({ input: '', output: '' });
      renderActiveView();
    };
    root.querySelectorAll('[data-rm-case]').forEach(btn => {
      btn.onclick = () => {
        syncCustomCasesFromDOM(root);
        S.studio.customCases.splice(Number(btn.dataset.rmCase), 1);
        renderActiveView();
      };
    });
    const saveCp = root.querySelector('#btn-cp-save');
    if (saveCp) saveCp.onclick = async () => {
      syncCustomCasesFromDOM(root);
      const validCases = S.studio.customCases.filter(c => c.input.trim() !== '' || c.output.trim() !== '');
      const payload = {
        title: root.querySelector('#cp-title').value,
        category: root.querySelector('#cp-cat').value,
        difficulty: root.querySelector('#cp-diff').value,
        statement: root.querySelector('#cp-stmt').value,
        input_format: root.querySelector('#cp-in').value,
        output_format: root.querySelector('#cp-out').value,
        sample_cases: validCases.slice(0, 2),
        judge_cases: validCases,
        solution_intuition: root.querySelector('#cp-intuition').value,
        solution_code: root.querySelector('#cp-code').value,
        verify_solution: true,
      };
      try {
        const res = await api('/api/custom_problems', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        await refreshBootstrapAndProblems();
        const vmsg = res.verify ? `（标程本地验题：${res.verify.verdict} ${res.verify.passed_cases}/${res.verify.total_cases}）` : '';
        toast('✅ 自定义题已入库！' + vmsg, 'ok');
        S.studio.customCases = [{ input: '', output: '' }, { input: '', output: '' }];
        renderActiveView();
      } catch (e) {
        toast(e.message, 'err');
      }
    };

    root.querySelectorAll('[data-open-problem]').forEach(el => {
      el.onclick = () => openProblem(el.dataset.openProblem);
    });
    root.querySelectorAll('[data-del-problem]').forEach(btn => {
      btn.onclick = async () => {
        if (!confirm('确定删除这道自定义题吗？')) return;
        try {
          await api(`/api/custom_problems/${encodeURIComponent(btn.dataset.delProblem)}`, { method: 'DELETE' });
          await refreshBootstrapAndProblems();
          renderActiveView();
          toast('已删除', 'ok');
        } catch (e) { toast(e.message, 'err'); }
      };
    });
  }

  function syncCustomCasesFromDOM(root) {
    const ins = root.querySelectorAll('.cp-case-in');
    const outs = root.querySelectorAll('.cp-case-out');
    ins.forEach((el, i) => {
      if (S.studio.customCases[i]) S.studio.customCases[i].input = el.value;
    });
    outs.forEach((el, i) => {
      if (S.studio.customCases[i]) S.studio.customCases[i].output = el.value;
    });
  }

  /* ---------------- Modals: Submission Snapshot & Settings ---------------- */
  function openModal(title, bodyHtml, footerHtml = '') {
    const root = document.getElementById('modal-root');
    root.innerHTML = `
      <div class="modal-box">
        <div class="modal-head">
          <span>${title}</span>
          <button class="icon-btn" id="modal-close-btn">✕</button>
        </div>
        <div class="modal-body">${bodyHtml}</div>
        ${footerHtml ? `<div class="modal-foot">${footerHtml}</div>` : ''}
      </div>
    `;
    root.classList.remove('hidden');
    root.onclick = (e) => { if (e.target === root) closeModal(); };
    document.getElementById('modal-close-btn').onclick = closeModal;
  }

  function closeModal() {
    document.getElementById('modal-root').classList.add('hidden');
  }

  function parseDurationInput(str) {
    const s = String(str || '').trim();
    if (!s) return null;
    if (/^\d+$/.test(s)) return Number(s);
    const parts = s.split(':').map(x => x.trim());
    if (parts.some(p => !/^\d+$/.test(p))) return null;
    if (parts.length === 2) return Number(parts[0]) * 60 + Number(parts[1]);
    if (parts.length === 3) return Number(parts[0]) * 3600 + Number(parts[1]) * 60 + Number(parts[2]);
    return null;
  }

  function openSubmissionModal(sub, probMeta) {
    const t = window.I18N.t;
    const title = `📜 提交溯源 · ${probMeta.lc_num ? probMeta.lc_num + '. ' : ''}${escapeHtml(window.I18N.tTitle(probMeta) || probMeta.title || sub.problem_id)}`;
    const body = `
      <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:14px">
        <span class="verdict-pill v-${sub.verdict}">${sub.verdict}</span>
        <span class="pill pill-muted">通过 ${sub.passed_cases}/${sub.total_cases} 组</span>
        <span class="pill pill-muted">最大运行 ${sub.max_time_ms}ms</span>
        <span id="mod-time-wrap" style="display:inline-flex;align-items:center;gap:6px">
          <span class="pill pill-cat" id="mod-time-pill">⏱ ${Views.fmtSec(sub.elapsed_sec || 0)}</span>
          <button class="btn btn-sm btn-ghost" id="mod-time-edit-btn" style="padding:3px 8px;font-size:11.5px">✎ ${t('mod_edit_time')}</button>
        </span>
        <span id="mod-time-editor" style="display:none;align-items:center;gap:6px">
          <input class="input" id="mod-time-input" style="width:116px;padding:4px 8px;font-size:12.5px;font-family:var(--font-mono)" placeholder="${t('mod_time_ph')}" value="${Views.fmtSec(sub.elapsed_sec || 0)}" />
          <button class="btn btn-sm btn-primary" id="mod-time-save-btn">${t('btn_save')}</button>
          <button class="btn btn-sm btn-ghost" id="mod-time-cancel-btn">${t('btn_cancel')}</button>
        </span>
        <span style="margin-left:auto;font-size:12px;color:var(--text-muted)">${sub.submitted_at}</span>
      </div>
      <pre style="margin:0;padding:14px;border-radius:12px;background:var(--bg-editor);border:1px solid var(--border-subtle);overflow-x:auto;font-family:var(--font-mono);font-size:13px;line-height:1.58"><code>${highlightCpp(sub.code || '')}</code></pre>
      ${sub.details && sub.details.compile_error ? `<div class="diff-box" style="margin-top:12px;color:var(--amber)">${escapeHtml(sub.details.compile_error)}</div>` : ''}
    `;
    const foot = `
      <button class="btn" id="mod-copy-code">📋 ${t('mod_copy')}</button>
      <button class="btn btn-primary" id="mod-retry-code">💻 ${t('mod_retry')}</button>
    `;
    openModal(title, body, foot);

    const timeWrap = document.getElementById('mod-time-wrap');
    const timeEditor = document.getElementById('mod-time-editor');
    const timeInput = document.getElementById('mod-time-input');
    const timePill = document.getElementById('mod-time-pill');
    const toggleEditor = (show) => {
      timeWrap.style.display = show ? 'none' : 'inline-flex';
      timeEditor.style.display = show ? 'inline-flex' : 'none';
      if (show) {
        timeInput.value = Views.fmtSec(sub.elapsed_sec || 0);
        timeInput.focus();
        timeInput.select();
      }
    };
    const saveTime = async () => {
      const sec = parseDurationInput(timeInput.value);
      if (sec === null || sec < 0 || sec > 86400) {
        toast(t('mod_time_invalid'), 'err');
        return;
      }
      try {
        await api(`/api/submissions/${sub.id}`, {
          method: 'PATCH',
          body: JSON.stringify({ elapsed_sec: sec }),
        });
        sub.elapsed_sec = sec;
        timePill.textContent = `⏱ ${Views.fmtSec(sec)}`;
        toggleEditor(false);
        // Sync open workspace history / calendar lists silently
        if (S.ws.problem && Array.isArray(S.ws.problem.submissions)) {
          const hit = S.ws.problem.submissions.find(x => x.id === sub.id);
          if (hit) hit.elapsed_sec = sec;
          if (S.activeView === 'workspace' && S.ws.leftTab === 'history') updateWorkspaceLeftPane(false);
        }
        if (S.cal && Array.isArray(S.cal.daySubs)) {
          const hit2 = S.cal.daySubs.find(x => x.id === sub.id);
          if (hit2) hit2.elapsed_sec = sec;
          if (S.activeView === 'calendar') renderActiveView();
        }
        toast(t('mod_time_saved', { sec: Views.fmtSec(sec) }), 'ok');
      } catch (e) {
        toast(e.message, 'err');
      }
    };

    document.getElementById('mod-time-edit-btn').onclick = () => toggleEditor(true);
    document.getElementById('mod-time-cancel-btn').onclick = () => toggleEditor(false);
    document.getElementById('mod-time-save-btn').onclick = saveTime;
    timeInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') { e.preventDefault(); saveTime(); }
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); toggleEditor(false); }
    });

    document.getElementById('mod-copy-code').onclick = () => {
      navigator.clipboard.writeText(sub.code || '');
      toast(t('toast_copied'), 'ok');
    };
    document.getElementById('mod-retry-code').onclick = () => {
      closeModal();
      openProblem(sub.problem_id, { overrideCode: sub.code });
    };
  }

  function openSettingsModal() {
    const st = S.settings || {};
    const t = window.I18N.t;
    const body = `
      <div class="form-field">
        <label>${t('set_lang')}</label>
        <select class="select" id="set-lang">
          <option value="zh" ${S.lang === 'zh' ? 'selected' : ''}>简体中文</option>
          <option value="en" ${S.lang === 'en' ? 'selected' : ''}>English</option>
        </select>
      </div>
      <div class="form-field">
        <label>${t('set_gxx')}</label>
        <input class="input" id="set-gxx" placeholder="D:\\msys64\\ucrt64\\bin\\g++.exe" value="${escapeHtml(st.gxx_path || '')}" />
        <div style="font-size:11.5px;color:var(--text-muted);margin-top:5px">${escapeHtml(S.compiler.version || '')}</div>
      </div>
      <div class="form-field">
        <label>${t('set_opt')}</label>
        <select class="select" id="set-opt">
          <option value="-O0" ${st.compile_opt === '-O0' ? 'selected' : ''}>${t('set_opt_o0')}</option>
          <option value="-O2" ${st.compile_opt === '-O2' ? 'selected' : ''}>${t('set_opt_o2')}</option>
        </select>
      </div>
      <hr style="border:none;border-top:1px solid var(--border-subtle);margin:18px 0" />
      <div class="form-field">
        <label>${t('set_key')}</label>
        <input class="input" type="password" id="set-gemini-key" placeholder="AIza..." value="${escapeHtml(st.gemini_api_key || '')}" />
      </div>
      <div class="form-field">
        <label>${t('set_model')}</label>
        <input class="input" id="set-gemini-model" value="${escapeHtml(st.gemini_model || 'gemini-2.5-flash')}" />
      </div>
    `;
    const foot = `
      <button class="btn" id="set-cancel">${t('btn_cancel')}</button>
      <button class="btn btn-primary" id="set-save">${t('btn_save')}</button>
    `;
    openModal(t('set_title'), body, foot);
    document.getElementById('set-cancel').onclick = closeModal;
    document.getElementById('set-save').onclick = async () => {
      try {
        const nextLang = document.getElementById('set-lang').value;
        const res = await api('/api/settings', {
          method: 'POST',
          body: JSON.stringify({
            lang: nextLang,
            gxx_path: document.getElementById('set-gxx').value.trim(),
            compile_opt: document.getElementById('set-opt').value,
            gemini_api_key: document.getElementById('set-gemini-key').value.trim(),
            gemini_model: document.getElementById('set-gemini-model').value.trim() || 'gemini-2.5-flash',
          }),
        });
        S.settings = res.settings;
        S.lang = res.settings.lang === 'en' ? 'en' : 'zh';
        S.settings.has_gemini_key = Boolean((res.settings.gemini_api_key || '').trim());
        S.compiler = res.compiler;
        syncSidebarMeta();
        closeModal();
        renderActiveView();
        toast(window.I18N.t('toast_saved'), 'ok');
      } catch (e) { toast(e.message, 'err'); }
    };
  }

  /* ---------------- Global Shell Events & Keyboard Shortcuts ---------------- */
  function bindGlobalEvents() {
    document.querySelectorAll('#nav-list .nav-item').forEach(btn => {
      btn.onclick = () => switchView(btn.dataset.view);
    });

    document.getElementById('global-blind-switch').onchange = (e) => {
      S.blindMode = e.target.checked;
      syncSidebarMeta();
      renderActiveView();
      toast(S.blindMode ? '已开启盲刷隐藏' : '已显示完整标签');
    };

    document.getElementById('btn-lang').onclick = async () => {
      S.lang = S.lang === 'zh' ? 'en' : 'zh';
      S.settings.lang = S.lang;
      syncSidebarMeta();
      renderActiveView();
      toast(window.I18N.t('toast_lang'));
      api('/api/settings', { method: 'POST', body: JSON.stringify({ lang: S.lang }) }).catch(() => {});
    };

    document.getElementById('btn-theme').onclick = async () => {
      const cur = document.documentElement.getAttribute('data-theme') || 'dark';
      const next = cur === 'dark' ? 'light' : 'dark';
      document.documentElement.setAttribute('data-theme', next);
      document.getElementById('btn-theme').textContent = next === 'dark' ? '☾' : '☀';
      S.settings.theme = next;
      api('/api/settings', { method: 'POST', body: JSON.stringify({ theme: next }) }).catch(() => {});
    };

    document.getElementById('btn-settings').onclick = openSettingsModal;

    // Keyboard shortcuts for Flashcards & Modal Esc
    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        closeModal();
        return;
      }
      if (S.activeView !== 'flashcards') return;
      if (['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement.tagName)) return;
      if (e.code === 'Space') {
        e.preventDefault();
        const fcEl = document.getElementById('fc-flip-card');
        if (fcEl) {
          S.fc.flipped = !S.fc.flipped;
          fcEl.classList.toggle('is-flipped', S.fc.flipped);
        }
      } else if (e.key === 'ArrowRight') {
        advanceFlashcard(1, 'slide-out-left');
      } else if (e.key === 'ArrowLeft') {
        advanceFlashcard(-1, 'slide-out-right');
      } else if (e.key === '1' || e.key === '2' || e.key === '3') {
        rateCurrentFlashcard(Number(e.key));
      }
    });

    window.addEventListener('resize', () => moveNavPill(S.activeView));
  }

  /* ---------------- Boot ---------------- */
  async function boot() {
    bindGlobalEvents();
    try {
      await refreshBootstrapAndProblems();
      S.blindMode = S.settings.blind_mode_default !== '0';
      moveNavPill('arena');
      renderActiveView();
    } catch (e) {
      toast('初始化失败：' + e.message, 'err');
    }
  }

  function connectLifecycleStream() {
    let es = null;
    let closedByUnload = false;
    function openStream() {
      if (closedByUnload) return;
      try {
        es = new EventSource('/api/stream');
        es.onerror = () => {
          try { es.close(); } catch (_) {}
          if (!closedByUnload) setTimeout(openStream, 2500);
        };
      } catch (_) {}
    }
    openStream();
    window.addEventListener('beforeunload', () => {
      closedByUnload = true;
      try { if (es) es.close(); } catch (_) {}
    });
  }

  document.addEventListener('DOMContentLoaded', () => {
    boot();
    connectLifecycleStream();
    setInterval(() => {
      fetch('/api/heartbeat', { method: 'POST' }).catch(() => {});
    }, 10000);
  });
})();
