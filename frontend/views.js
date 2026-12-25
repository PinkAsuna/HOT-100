/* ============================================================
   HOT100 ACM Studio — Clean Minimalist Views
   ============================================================ */

(function () {
  function fmtSec(sec) {
    sec = Math.max(0, Math.floor(sec || 0));
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    const h = Math.floor(m / 60);
    if (h > 0) {
      return `${String(h).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
    }
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }

  function diffClass(d) {
    if (d === '简单') return 'pill-easy';
    if (d === '困难') return 'pill-hard';
    return 'pill-medium';
  }

  function masteryBadge(m) {
    if (m >= 3) return `<span class="pill pill-easy">秒杀</span>`;
    if (m === 2) return `<span class="pill pill-medium">模糊</span>`;
    if (m === 1) return `<span class="pill pill-hard">生疏</span>`;
    return `<span class="pill pill-muted">未背</span>`;
  }

  function renderMarkdown(md) {
    if (!md) return '<p style="color:var(--text-muted)">暂无内容</p>';
    const blocks = [];
    let text = md.replace(/\r\n/g, '\n');

    text = text.replace(/```([a-zA-Z0-9_+-]*)\n([\s\S]*?)```/g, (_, lang, code) => {
      const idx = blocks.length;
      const isCpp = /cpp|c\+\+|c$/i.test(lang || '');
      const rendered = isCpp ? highlightCpp(code.trimEnd()) : escapeHtml(code.trimEnd());
      blocks.push(`<pre><code>${rendered}</code></pre>`);
      return `@@CODEBLOCK_${idx}@@`;
    });

    const lines = text.split('\n');
    let html = '';
    let inUl = false;
    let inOl = false;

    const closeLists = () => {
      if (inUl) { html += '</ul>'; inUl = false; }
      if (inOl) { html += '</ol>'; inOl = false; }
    };

    const fmtInline = (s) => {
      let r = escapeHtml(s);
      r = r.replace(/`([^`]+)`/g, '<code>$1</code>');
      r = r.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
      r = r.replace(/\*([^*]+)\*/g, '<em>$1</em>');
      return r;
    };

    for (const raw of lines) {
      const line = raw.trimEnd();
      const cbMatch = line.trim().match(/^@@CODEBLOCK_(\d+)@@$/);
      if (cbMatch) {
        closeLists();
        html += blocks[Number(cbMatch[1])];
        continue;
      }
      if (line.trim() === '---' || line.trim() === '***') {
        closeLists();
        html += '<hr style="border:none;border-top:1px solid var(--border-subtle);margin:14px 0" />';
        continue;
      }
      if (/^####\s+/.test(line)) { closeLists(); html += `<h4>${fmtInline(line.replace(/^####\s+/, ''))}</h4>`; continue; }
      if (/^###\s+/.test(line)) { closeLists(); html += `<h3>${fmtInline(line.replace(/^###\s+/, ''))}</h3>`; continue; }
      if (/^##\s+/.test(line)) { closeLists(); html += `<h3>${fmtInline(line.replace(/^##\s+/, ''))}</h3>`; continue; }
      if (/^>\s?/.test(line)) { closeLists(); html += `<blockquote>${fmtInline(line.replace(/^>\s?/, ''))}</blockquote>`; continue; }
      if (/^[-*]\s+/.test(line.trim())) {
        if (inOl) { html += '</ol>'; inOl = false; }
        if (!inUl) { html += '<ul>'; inUl = true; }
        html += `<li>${fmtInline(line.trim().replace(/^[-*]\s+/, ''))}</li>`;
        continue;
      }
      if (/^\d+\.\s+/.test(line.trim())) {
        if (inUl) { html += '</ul>'; inUl = false; }
        if (!inOl) { html += '<ol>'; inOl = true; }
        html += `<li>${fmtInline(line.trim().replace(/^\d+\.\s+/, ''))}</li>`;
        continue;
      }
      if (line.trim() === '') { closeLists(); continue; }
      closeLists();
      html += `<p>${fmtInline(line)}</p>`;
    }
    closeLists();
    return html;
  }

  function displayTitle(p, blind) {
    if (!p) return '';
    if (blind) return p.title;
    const prefix = p.lc_num ? `${p.lc_num}. ` : (p.source === 'hybrid' ? '[综合] ' : '[自建] ');
    return `${prefix}${p.title}`;
  }

  function renderBadges(p, blind) {
    if (blind) {
      return `<span class="pill pill-blind">盲刷中</span>`;
    }
    return `
      <span class="pill ${diffClass(p.difficulty)}">${escapeHtml(p.difficulty)}</span>
      <span class="pill pill-cat">${escapeHtml(p.category)}</span>
      ${p.is_must_memorize ? '<span class="pill pill-must">必背</span>' : ''}
      ${p.source === 'hybrid' ? '<span class="pill pill-cyan">综合</span>' : ''}
      ${p.source === 'custom' ? '<span class="pill pill-muted">自建</span>' : ''}
    `;
  }

  /* ==========================================================
     VIEW 1: ARENA (Minimalist Blind Contest)
     ========================================================== */
  function renderArena(root, S) {
    const cfg = S.contest.config;
    const blind = S.blindMode;
    const letters = 'ABCDEFGHIJ';

    let cardsHtml = '';
    if (S.contest.shuffling) {
      cardsHtml = `
        <div class="shuffle-stage">
          <div class="deck-fan">
            <div class="deck-card">A</div>
            <div class="deck-card">B</div>
            <div class="deck-card">C</div>
          </div>
          <div style="font-weight:600;font-size:13.5px;color:var(--text-secondary)">抽题中...</div>
        </div>
      `;
    } else if (S.contest.drawn.length > 0) {
      const solvedCount = S.contest.drawn.filter(d => {
        const fresh = S.problems.find(p => p.id === d.id);
        return fresh && fresh.solved;
      }).length;
      cardsHtml = `
        <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:14px;flex-wrap:wrap;gap:10px">
          <div style="display:flex;align-items:center;gap:10px">
            <span style="font-size:15px;font-weight:750">本轮题目</span>
            <span class="pill pill-muted">${solvedCount} / ${S.contest.drawn.length}</span>
          </div>
          <div style="display:flex;gap:8px">
            <button class="btn btn-sm" id="btn-arena-redeal">换一批</button>
            <button class="btn btn-sm btn-primary" id="btn-arena-start-first">开始作答</button>
          </div>
        </div>
        <div class="contest-grid">
          ${S.contest.drawn.map((item, idx) => {
            const p = S.problems.find(x => x.id === item.id) || item;
            const solved = p.solved;
            return `
              <div class="contest-card ${solved ? 'solved-card' : ''}" data-open-contest="${idx}" style="animation-delay:${idx * 75}ms">
                <div class="contest-card-top">
                  <div style="display:flex;align-items:center;gap:10px">
                    <div class="contest-letter">${letters[idx] || idx + 1}</div>
                    <span style="font-size:12px;font-weight:700;color:var(--text-muted)">TASK ${letters[idx] || idx + 1}</span>
                  </div>
                  ${solved
                    ? '<span class="verdict-pill v-AC">AC</span>'
                    : (p.last_verdict ? `<span class="verdict-pill v-${p.last_verdict}">${p.last_verdict}</span>` : '<span class="pill pill-muted">待做</span>')}
                </div>
                <div class="contest-card-title">${escapeHtml(displayTitle(p, blind))}</div>
                <div class="contest-card-meta">${renderBadges(p, blind)}</div>
                <div class="contest-card-foot">
                  <span>${p.best_elapsed_sec ? fmtSec(p.best_elapsed_sec) : '未计时'}</span>
                  <span style="color:var(--accent);font-weight:700">作答 →</span>
                </div>
              </div>
            `;
          }).join('')}
        </div>
      `;
    }

    root.innerHTML = `
      <div class="view-page">
        <div class="page-header">
          <h1 class="page-title">盲抽实战</h1>
          <div style="display:flex;gap:8px">
            <button class="btn btn-sm" id="btn-jump-recite">背题翻牌</button>
            <button class="btn btn-sm" id="btn-jump-ai">综合出题</button>
          </div>
        </div>

        <div class="arena-hero">
          <div class="arena-controls" style="margin-top:0">
            <div class="control-group">
              <label class="ctrl-lbl">题数</label>
              <div class="count-pills">
                ${[1, 2, 3, 4, 5].map(n => `
                  <button class="count-btn ${cfg.count === n ? 'active' : ''}" data-draw-count="${n}">${n}</button>
                `).join('')}
              </div>
            </div>

            <div class="control-group">
              <label class="ctrl-lbl">来源</label>
              <div class="chip-row">
                ${[['all', '全部'], ['hot100', 'HOT 100'], ['hybrid', '综合'], ['custom', '自建']].map(([val, lbl]) => `
                  <button class="chip ${cfg.sourceMode === val ? 'active' : ''}" data-draw-src="${val}">${lbl}</button>
                `).join('')}
              </div>
            </div>

            <div class="control-group">
              <label class="ctrl-lbl">难度</label>
              <div class="chip-row">
                ${['简单', '中等', '困难'].map(d => `
                  <button class="chip ${cfg.difficulties.includes(d) ? 'active' : ''}" data-draw-diff="${d}">${d}</button>
                `).join('')}
              </div>
            </div>

            <div class="control-group">
              <label class="ctrl-lbl">筛选</label>
              <div class="chip-row">
                <button class="chip ${cfg.only_unsolved ? 'active' : ''}" id="chip-only-unsolved">仅未 AC</button>
                <button class="chip ${cfg.only_must_memorize ? 'active' : ''}" id="chip-only-must">必背</button>
              </div>
            </div>
          </div>

          <div class="arena-cta-row">
            <button class="btn btn-primary" id="btn-draw-now">开始盲抽</button>
            <button class="btn" id="btn-draw-daily2">2 题手感</button>
            <button class="btn" id="btn-draw-mock3">3 题模拟</button>
          </div>
        </div>

        <div id="arena-cards-area">${cardsHtml}</div>
      </div>
    `;
  }

  /* ==========================================================
     VIEW 2: WORKSPACE (Clean Split-Pane ACM IDE)
     ========================================================== */
  function renderWorkspace(root, S) {
    const p = S.ws.problem;
    if (!p) {
      root.innerHTML = `
        <div class="view-page" style="text-align:center;padding-top:120px">
          <div style="font-size:15px;font-weight:700;color:var(--text-secondary);margin-bottom:18px">当前未打开题目</div>
          <div style="display:flex;justify-content:center;gap:10px">
            <button class="btn btn-primary" data-go-view="arena">去盲抽</button>
            <button class="btn" data-go-view="bank">浏览题库</button>
          </div>
        </div>
      `;
      return;
    }

    const blind = S.blindMode && !S.ws.forceRevealMeta;
    const letters = 'ABCDEFGHIJ';
    const contestSwitcher = S.contest.drawn.length > 0 ? `
      <div class="contest-switcher">
        ${S.contest.drawn.map((item, idx) => {
          const fresh = S.problems.find(x => x.id === item.id) || item;
          const active = item.id === p.id;
          return `<button class="cs-pill ${active ? 'active' : ''} ${fresh.solved ? 'done' : ''}" data-switch-contest="${idx}">
            ${letters[idx] || idx + 1}${fresh.solved ? ' ✓' : ''}
          </button>`;
        }).join('')}
      </div>
    ` : '';

    let leftBody = '';
    if (S.ws.leftTab === 'statement') {
      const samples = (p.sample_cases || []).map((sc, i) => `
        <div class="sample-card">
          <div class="sample-head">
            <span>样例 ${i + 1}</span>
            <div style="display:flex;gap:6px">
              <button class="btn btn-sm" data-fill-sample="${i}">填入自测</button>
              <button class="btn btn-sm btn-ghost" data-copy-sample="${i}">复制</button>
            </div>
          </div>
          <div class="sample-grid">
            <div class="sample-col">
              <div class="sample-col-lbl">stdin</div>
              <pre class="sample-pre">${escapeHtml(sc.input || '')}</pre>
            </div>
            <div class="sample-col">
              <div class="sample-col-lbl">stdout</div>
              <pre class="sample-pre">${escapeHtml(sc.output || '')}</pre>
            </div>
          </div>
          ${sc.explanation ? `<div class="sample-exp">${escapeHtml(sc.explanation)}</div>` : ''}
        </div>
      `).join('');

      const baseCnt = p.judge_cases_count || (p.sample_cases || []).length;
      const hasStress = p.source === 'hot100' || p.source === 'hybrid';
      leftBody = `
        <div style="display:flex;flex-wrap:wrap;gap:6px;margin-bottom:14px;align-items:center">
          ${renderBadges(p, blind)}
          <span class="pill pill-muted">${baseCnt} 组基础${hasStress ? ' + 2 组大数据压测' : ''}</span>
          ${p.judge_mode && p.judge_mode !== 'exact' ? `<span class="pill pill-cyan">${escapeHtml(p.judge_mode)}</span>` : ''}
          ${blind ? `<button class="btn btn-sm btn-ghost" id="btn-ws-peek-meta" style="margin-left:auto">显示标签</button>` : ''}
        </div>
        <div class="md-body">${renderMarkdown(p.statement)}</div>
        <div class="io-box">
          <div class="io-box-title">输入格式</div>
          <div class="md-body">${renderMarkdown(p.input_format)}</div>
        </div>
        <div class="io-box">
          <div class="io-box-title">输出格式</div>
          <div class="md-body">${renderMarkdown(p.output_format)}</div>
        </div>
        ${p.constraints_text ? `
          <div class="io-box">
            <div class="io-box-title">数据范围</div>
            <div class="md-body">${renderMarkdown(p.constraints_text)}</div>
          </div>
        ` : ''}
        <div style="margin-top:16px">${samples}</div>
      `;
    } else if (S.ws.leftTab === 'solution') {
      const rev = S.ws.revealed;
      leftBody = `
        <div class="reveal-card ${rev.hint ? 'open' : ''}">
          <button class="reveal-head" data-toggle-reveal="hint">
            <span>启发提示</span>
            <span class="reveal-chev">▼</span>
          </button>
          <div class="reveal-body-wrap"><div class="reveal-body-inner"><div class="reveal-body md-body">
            ${renderMarkdown(p.hint_text || '暂无提示')}
          </div></div></div>
        </div>

        <div class="reveal-card ${rev.intuition ? 'open' : ''}">
          <button class="reveal-head" data-toggle-reveal="intuition">
            <span>思路与避坑</span>
            <span class="reveal-chev">▼</span>
          </button>
          <div class="reveal-body-wrap"><div class="reveal-body-inner"><div class="reveal-body md-body">
            ${renderMarkdown(p.solution_intuition || '暂无解析')}
          </div></div></div>
        </div>

        <div class="reveal-card ${rev.code ? 'open' : ''}">
          <button class="reveal-head" data-toggle-reveal="code">
            <span>ACM C++17 参考代码</span>
            <span class="reveal-chev">▼</span>
          </button>
          <div class="reveal-body-wrap"><div class="reveal-body-inner"><div class="reveal-body">
            <div style="display:flex;gap:8px;margin-bottom:10px">
              <button class="btn btn-sm" id="btn-copy-sol">复制</button>
              <button class="btn btn-sm btn-primary" id="btn-load-sol">载入编辑器</button>
            </div>
            <pre style="margin:0;padding:12px;border-radius:10px;background:var(--bg-editor);border:1px solid var(--border-subtle);overflow-x:auto;font-family:var(--font-mono);font-size:12.5px;line-height:1.55"><code>${highlightCpp(p.solution_code || '')}</code></pre>
          </div></div></div>
        </div>

        ${p.chat_history_note ? `
          <div class="reveal-card ${rev.chat ? 'open' : ''}">
            <button class="reveal-head" data-toggle-reveal="chat">
              <span>原聊天室复盘记录</span>
              <span class="reveal-chev">▼</span>
            </button>
            <div class="reveal-body-wrap"><div class="reveal-body-inner"><div class="reveal-body md-body">
              ${renderMarkdown(p.chat_history_note)}
            </div></div></div>
          </div>
        ` : ''}
      `;
    } else {
      const subs = p.submissions || [];
      leftBody = subs.length === 0 ? `
        <div style="text-align:center;padding:56px 16px;color:var(--text-muted);font-size:13px">暂无提交记录</div>
      ` : subs.map(s => `
        <div class="sub-item" data-inspect-sub-ws="${s.id}">
          <div style="display:flex;align-items:center;gap:10px;min-width:0">
            <span class="verdict-pill v-${s.verdict}">${s.verdict}</span>
            <div>
              <div style="font-weight:700;font-size:13px">${s.passed_cases}/${s.total_cases} · ${s.max_time_ms}ms</div>
              <div style="font-size:11.5px;color:var(--text-muted);margin-top:2px">${s.submitted_at}${s.elapsed_sec ? ` · ${fmtSec(s.elapsed_sec)}` : ''}</div>
            </div>
          </div>
          <span class="btn btn-sm">代码</span>
        </div>
      `).join('');
    }

    let consoleBody = '';
    if (S.ws.consoleTab === 'custom') {
      const cr = S.ws.customResult;
      let outHtml = '<span style="color:var(--text-muted)">Ctrl+Enter 运行</span>';
      if (S.ws.running) {
        outHtml = '<div class="judge-progress" style="padding:16px"><div class="progress-track"><div class="progress-bar-indet"></div></div><div style="font-size:12px;color:var(--text-secondary)">编译运行中...</div></div>';
      } else if (cr) {
        if (cr.verdict === 'CE') {
          outHtml = `<div style="color:var(--amber);font-weight:700;margin-bottom:6px">CE (${cr.compile_ms || 0}ms)</div>${escapeHtml(cr.compile_error || '')}`;
        } else if (cr.verdict === 'TLE') {
          outHtml = `<div style="color:#7c3aed;font-weight:700;margin-bottom:6px">TLE</div>${escapeHtml(cr.stderr || '')}`;
        } else if (cr.verdict === 'RE') {
          outHtml = `<div style="color:var(--rose);font-weight:700;margin-bottom:6px">RE (${cr.time_ms}ms)</div>${escapeHtml(cr.stderr || '')}\n${escapeHtml(cr.stdout || '')}`;
        } else {
          outHtml = `<div style="color:var(--green);font-weight:700;margin-bottom:6px">OK · 编译 ${cr.compile_ms}ms · 运行 ${cr.time_ms}ms</div>${escapeHtml(cr.stdout || '(空)')}${cr.stderr ? `\n<span style="color:var(--amber)">[stderr]\n${escapeHtml(cr.stderr)}</span>` : ''}`;
        }
      }
      consoleBody = `
        <div class="custom-io-grid">
          <div class="custom-io-col">
            <div style="font-size:11.5px;color:var(--text-muted);font-weight:700">stdin</div>
            <textarea id="ws-custom-stdin" placeholder="输入测试数据...">${escapeHtml(S.ws.customInput)}</textarea>
          </div>
          <div class="custom-io-col">
            <div style="font-size:11.5px;color:var(--text-muted);font-weight:700">stdout</div>
            <div class="custom-output-box">${outHtml}</div>
          </div>
        </div>
      `;
    } else {
      const jr = S.ws.judgeResult;
      if (S.ws.judging) {
        consoleBody = `
          <div class="judge-progress">
            <div class="progress-track"><div class="progress-bar-indet"></div></div>
            <div style="font-weight:650;font-size:13px;color:var(--text-secondary)">编译并评测基础用例 + 大数据压测中...</div>
          </div>
        `;
      } else if (!jr) {
        consoleBody = `<div style="text-align:center;padding:34px;color:var(--text-muted);font-size:13px">Ctrl+Shift+Enter 提交判题</div>`;
      } else {
        const j = jr.judge || jr;
        const verdictText = {
          AC: 'Accepted',
          WA: 'Wrong Answer',
          CE: 'Compile Error',
          TLE: 'Time Limit Exceeded',
          RE: 'Runtime Error',
        }[j.verdict] || j.verdict;

        let detailBlock = '';
        if (j.verdict === 'CE') {
          detailBlock = `<div class="diff-box" style="color:var(--amber)">${escapeHtml(j.compile_error || '')}</div>`;
        } else {
          const pills = (j.cases || []).map((c, idx) => `
            <span class="case-pill verdict-pill v-${c.verdict}" style="animation-delay:${idx * 45}ms">
              ${c.is_stress ? '压测 ' : ''}#${c.index} ${c.verdict} ${c.time_ms}ms
            </span>
          `).join('');
          const firstBad = (j.cases || []).find(c => c.verdict !== 'AC');
          const badHtml = firstBad ? `
            <div class="diff-box">
              <div style="font-weight:750;margin-bottom:6px;color:var(--rose)">
                ${firstBad.is_stress ? '大数据压测未通过' : '未通过用例'} #${firstBad.index}（${firstBad.verdict}）
              </div>
              <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:10px">
                <div><div style="color:var(--text-muted);font-size:11px">输入</div><pre class="sample-pre">${escapeHtml(firstBad.input || '')}</pre></div>
                <div><div style="color:var(--green);font-size:11px">期望</div><pre class="sample-pre">${escapeHtml(firstBad.expected || '')}</pre></div>
                <div><div style="color:var(--rose);font-size:11px">输出${firstBad.stderr ? ' / 错误' : ''}</div><pre class="sample-pre">${escapeHtml(firstBad.actual || firstBad.stderr || '(空)')}</pre></div>
              </div>
            </div>
          ` : '';
          detailBlock = `<div class="case-pills">${pills}</div>${badHtml}`;
        }

        consoleBody = `
          <div class="judge-banner ${j.verdict}">
            <div>
              <div style="font-size:15px;font-weight:800">${verdictText}</div>
              <div style="font-size:12px;color:var(--text-secondary);margin-top:2px">
                ${j.passed_cases}/${j.total_cases} 通过 · 最大 ${j.max_time_ms || 0}ms · 用时 ${fmtSec(S.ws.timerSec)}
              </div>
            </div>
            <span class="verdict-pill v-${j.verdict}" style="font-size:12.5px">${j.verdict}</span>
          </div>
          ${detailBlock}
        `;
      }
    }

    root.innerHTML = `
      <div class="view-page-full">
        <div class="ws-topbar">
          <div class="ws-left-group">
            ${contestSwitcher}
            <div class="ws-title-text" title="${escapeHtml(displayTitle(p, blind))}">${escapeHtml(displayTitle(p, blind))}</div>
          </div>
          <div class="ws-right-group">
            <div class="timer-box ${S.ws.timerRunning ? 'running' : ''}" id="ws-timer-box">
              <span class="timer-dot"></span>
              <span id="ws-timer-display">${fmtSec(S.ws.timerSec)}</span>
              <button class="timer-btn" id="btn-timer-toggle" title="暂停/继续">${S.ws.timerRunning ? '⏸' : '▶'}</button>
              <button class="timer-btn" id="btn-timer-reset" title="重置">↺</button>
            </div>
            <button class="btn btn-sm" id="btn-ws-to-fc">背题卡</button>
          </div>
        </div>

        <div class="ws-split" id="ws-split">
          <section class="ws-pane-left" id="ws-pane-left" style="width:${S.ws.splitRatio}%">
            <div class="tab-bar">
              <button class="tab-btn ${S.ws.leftTab === 'statement' ? 'active' : ''}" data-ws-ltab="statement">题面</button>
              <button class="tab-btn ${S.ws.leftTab === 'solution' ? 'active' : ''}" data-ws-ltab="solution">解答</button>
              <button class="tab-btn ${S.ws.leftTab === 'history' ? 'active' : ''}" data-ws-ltab="history">记录 (${(p.submissions || []).length})</button>
            </div>
            <div class="pane-scroll pane-swap-in" id="ws-left-body">${leftBody}</div>
          </section>

          <div class="ws-resizer" id="ws-resizer"></div>

          <section class="ws-pane-right">
            <div class="editor-toolbar">
              <div class="snippet-group">
                <button class="btn btn-sm btn-ghost" data-snippet="base">框架</button>
                <button class="btn btn-sm btn-ghost" data-snippet="list">链表</button>
                <button class="btn btn-sm btn-ghost" data-snippet="tree">建树</button>
                <button class="btn btn-sm btn-ghost" data-snippet="graph">建图</button>
              </div>
              <div style="display:flex;align-items:center;gap:6px">
                <span id="draft-status" style="font-size:11px;color:var(--text-muted)">C++17</span>
                <button class="btn btn-sm btn-ghost" id="btn-font-dec">A-</button>
                <button class="btn btn-sm btn-ghost" id="btn-font-inc">A+</button>
              </div>
            </div>

            <div class="editor-container" id="cpp-editor-mount"></div>

            <div class="ws-console ${S.ws.consoleExpanded ? 'expanded' : ''}" id="ws-console">
              <div class="console-bar">
                <div class="console-tabs">
                  <button class="btn btn-sm ${S.ws.consoleTab === 'custom' ? 'btn-primary' : 'btn-ghost'}" data-ws-ctab="custom">自测</button>
                  <button class="btn btn-sm ${S.ws.consoleTab === 'judge' ? 'btn-primary' : 'btn-ghost'}" data-ws-ctab="judge">判题</button>
                  <button class="btn btn-sm btn-ghost" id="btn-console-expand">${S.ws.consoleExpanded ? '收起' : '展开'}</button>
                </div>
                <div style="display:flex;gap:8px">
                  <button class="btn btn-sm" id="btn-run-custom" ${S.ws.running || S.ws.judging ? 'disabled' : ''}>运行</button>
                  <button class="btn btn-sm btn-success" id="btn-submit-judge" ${S.ws.running || S.ws.judging ? 'disabled' : ''}>提交判题</button>
                </div>
              </div>
              <div class="console-body pane-swap-in" id="ws-console-body">${consoleBody}</div>
            </div>
          </section>
        </div>
      </div>
    `;
  }

  /* ==========================================================
     VIEW 3: 3D FLASHCARD RECITE MODE
     ========================================================== */
  function renderFlashcards(root, S) {
    const fc = S.fc;
    const card = fc.cards[fc.idx];
    const blind = S.blindMode;

    let stageHtml = '';
    if (fc.loading) {
      stageHtml = `<div class="shuffle-stage"><div class="deck-fan"><div class="deck-card">A</div><div class="deck-card">B</div><div class="deck-card">C</div></div></div>`;
    } else if (!card) {
      stageHtml = `<div class="card" style="padding:48px;text-align:center;color:var(--text-secondary)">当前卡组已空</div>`;
    } else {
      stageHtml = `
        <div class="fc-stage">
          <div style="display:flex;align-items:center;justify-content:space-between;font-size:12.5px;color:var(--text-muted)">
            <span>${fc.idx + 1} / ${fc.cards.length}</span>
            <div style="display:flex;gap:6px;align-items:center">
              ${masteryBadge(card.mastery)}
              <span class="pill pill-muted">${card.review_count || 0} 次</span>
            </div>
          </div>

          <div class="flip-scene">
            <div class="flip-card ${fc.flipped ? 'is-flipped' : ''} ${fc.animClass || ''}" id="fc-flip-card">
              <div class="flip-face flip-face-front">
                <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:14px">
                  <div style="display:flex;gap:6px;flex-wrap:wrap">${renderBadges(card, blind)}</div>
                  <span style="font-size:11.5px;color:var(--text-muted)">Space 翻面</span>
                </div>
                <h2 style="margin:0 0 12px;font-size:22px;font-weight:800">${escapeHtml(displayTitle(card, blind))}</h2>
                <div class="md-body" style="flex:1">${renderMarkdown(card.statement)}</div>
                <div class="io-box" style="margin-top:10px">
                  <div class="io-box-title">输入 / 输出</div>
                  <div class="md-body" style="font-size:12.5px;color:var(--text-secondary)">
                    ${renderMarkdown(card.input_format || '')}
                    ${renderMarkdown(card.output_format || '')}
                  </div>
                </div>
                ${fc.showHint ? `
                  <div style="padding:10px 14px;border-radius:10px;background:var(--amber-soft);font-size:12.5px;margin-top:8px">
                    ${escapeHtml(card.hint_text || '')}
                  </div>
                ` : ''}
                <div style="display:flex;justify-content:space-between;align-items:center;margin-top:14px;padding-top:10px;border-top:1px solid var(--border-subtle)">
                  <button class="btn btn-sm" id="btn-fc-hint" type="button">${fc.showHint ? '隐藏提示' : '提示'}</button>
                  <span style="font-size:12px;color:var(--accent);font-weight:650">点击翻面 →</span>
                </div>
              </div>

              <div class="flip-face flip-face-back">
                <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:10px">
                  <div style="display:flex;gap:6px;flex-wrap:wrap">${renderBadges(card, false)}</div>
                  <div style="display:flex;gap:6px">
                    <button class="btn btn-sm btn-primary" id="btn-fc-practice">手敲</button>
                    <button class="btn btn-sm" id="btn-fc-flip-back">翻回</button>
                  </div>
                </div>
                <h3 style="margin:0 0 8px;font-size:17px">${escapeHtml(displayTitle(card, false))}</h3>
                <div class="md-body" style="margin-bottom:12px">${renderMarkdown(card.solution_intuition || '')}</div>
                <pre style="margin:0;padding:12px;border-radius:10px;background:var(--bg-editor);border:1px solid var(--border-subtle);overflow-x:auto;font-family:var(--font-mono);font-size:12px;line-height:1.5;max-height:240px"><code>${highlightCpp(card.solution_code || '')}</code></pre>
              </div>
            </div>
          </div>

          <div class="fc-rate-bar">
            <button class="btn" id="btn-fc-prev">←</button>
            <button class="rate-btn rate-1" data-fc-rate="1">1 生疏</button>
            <button class="rate-btn rate-2" data-fc-rate="2">2 模糊</button>
            <button class="rate-btn rate-3" data-fc-rate="3">3 秒杀</button>
            <button class="btn" id="btn-fc-next">→</button>
          </div>
        </div>
      `;
    }

    root.innerHTML = `
      <div class="view-page">
        <div class="page-header">
          <h1 class="page-title">背题翻牌</h1>
          <div class="chip-row">
            <button class="chip ${fc.mode === 'must' ? 'active' : ''}" data-fc-mode="must">必背</button>
            <button class="chip ${fc.mode === 'weak' ? 'active' : ''}" data-fc-mode="weak">待巩固</button>
            <button class="chip ${fc.mode === 'all' ? 'active' : ''}" data-fc-mode="all">全部</button>
            <button class="chip ${fc.shuffle ? 'active' : ''}" id="btn-fc-shuffle">乱序</button>
            <select class="select" id="fc-cat-select" style="padding:5px 10px">
              <option value="">全部分类</option>
              ${S.categories.map(c => `<option value="${escapeHtml(c)}" ${fc.category === c ? 'selected' : ''}>${escapeHtml(c)}</option>`).join('')}
            </select>
          </div>
        </div>
        ${stageHtml}
      </div>
    `;
  }

  /* ==========================================================
     VIEW 4: PROBLEM BANK
     ========================================================== */
  function renderBank(root, S) {
    const bk = S.bank;
    const blind = S.blindMode;
    const q = (bk.search || '').trim().toLowerCase();

    const filtered = S.problems.filter(p => {
      if (bk.source !== 'all' && p.source !== bk.source) return false;
      if (bk.filter === 'solved' && !p.solved) return false;
      if (bk.filter === 'unsolved' && p.solved) return false;
      if (bk.filter === 'must' && !p.is_must_memorize) return false;
      if (q) {
        const hay = `${p.id} ${p.lc_num || ''} ${p.title} ${blind ? '' : p.category}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    const renderRow = (p, idx) => `
      <div class="bank-row item-glide" data-open-problem="${escapeHtml(p.id)}" style="animation-delay:${Math.min(idx, 14) * 16}ms">
        <div style="text-align:center;font-size:14px">${p.solved ? '<span style="color:var(--green)">✓</span>' : (p.last_verdict ? '<span style="color:var(--amber)">●</span>' : '<span style="color:var(--text-muted)">○</span>')}</div>
        <div style="font-family:var(--font-mono);font-size:12px;color:var(--text-muted);font-weight:700">${blind ? '---' : escapeHtml(p.id)}</div>
        <div style="font-weight:700;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${escapeHtml(p.title)}</div>
        <div style="display:flex;gap:5px;flex-wrap:wrap">${renderBadges(p, blind)}</div>
        <div style="font-size:12px;color:var(--text-muted);font-variant-numeric:tabular-nums;min-width:60px;text-align:right">
          ${p.best_elapsed_sec ? fmtSec(p.best_elapsed_sec) : (p.total_submissions ? `${p.total_submissions}次` : '')}
        </div>
        <div style="display:flex;gap:5px">
          ${p.source !== 'hot100' ? `<button class="btn btn-sm btn-danger" data-del-problem="${escapeHtml(p.id)}">删</button>` : ''}
          <button class="btn btn-sm" data-open-problem="${escapeHtml(p.id)}">做题</button>
        </div>
      </div>
    `;

    let listHtml = '';
    if (bk.grouped && !blind) {
      const byCat = new Map();
      for (const p of filtered) {
        if (!byCat.has(p.category)) byCat.set(p.category, []);
        byCat.get(p.category).push(p);
      }
      listHtml = Array.from(byCat.entries()).map(([cat, arr]) => {
        const done = arr.filter(x => x.solved).length;
        const pct = arr.length ? Math.round((done / arr.length) * 100) : 0;
        return `
          <div class="cat-section">
            <div class="cat-section-head">
              <div class="cat-section-title">
                <span>${escapeHtml(cat)}</span>
                <span class="pill pill-muted">${done}/${arr.length}</span>
              </div>
              <div style="display:flex;align-items:center;gap:10px">
                <div class="mini-progress"><div class="mini-progress-fill" style="width:${pct}%"></div></div>
                <span style="font-size:11.5px;color:var(--text-muted);width:34px;text-align:right">${pct}%</span>
              </div>
            </div>
            <div class="bank-list">${arr.map((p, i) => renderRow(p, i)).join('')}</div>
          </div>
        `;
      }).join('');
    } else {
      listHtml = `<div class="bank-list">${filtered.map((p, i) => renderRow(p, i)).join('')}</div>`;
    }

    const bodyHtml = filtered.length === 0 ? `<div class="card pane-swap-in" style="padding:36px;text-align:center;color:var(--text-muted)">无匹配题目</div>` : listHtml;
    const existingList = root.querySelector('#bank-list-container');
    if (existingList && S._partialBankUpdate) {
      existingList.innerHTML = bodyHtml;
      root.querySelectorAll('[data-bank-src]').forEach(b => b.classList.toggle('active', b.dataset.bankSrc === bk.source));
      root.querySelectorAll('[data-bank-flt]').forEach(b => b.classList.toggle('active', b.dataset.bankFlt === bk.filter));
      const grpBtn = root.querySelector('#btn-bank-group');
      if (grpBtn) {
        grpBtn.classList.toggle('btn-primary', bk.grouped && !blind);
        grpBtn.textContent = (bk.grouped && !blind) ? '按分类显示' : '列表显示';
      }
      return;
    }

    root.innerHTML = `
      <div class="view-page">
        <div class="page-header">
          <h1 class="page-title">题库总览</h1>
          <button class="btn btn-sm ${bk.grouped && !blind ? 'btn-primary' : ''}" id="btn-bank-group">
            ${bk.grouped && !blind ? '按分类显示' : '列表显示'}
          </button>
        </div>

        <div class="bank-toolbar">
          <input class="input" id="bank-search" style="width:240px" placeholder="搜索题名或题号..." value="${escapeHtml(bk.search)}" />
          <div class="chip-row">
            ${[['all', '全部'], ['hot100', 'HOT 100'], ['hybrid', '综合'], ['custom', '自建']].map(([v, l]) => `
              <button class="chip ${bk.source === v ? 'active' : ''}" data-bank-src="${v}">${l}</button>
            `).join('')}
          </div>
          <div class="chip-row">
            ${[['all', '全部'], ['unsolved', '未 AC'], ['solved', '已 AC'], ['must', '必背']].map(([v, l]) => `
              <button class="chip ${bk.filter === v ? 'active' : ''}" data-bank-flt="${v}">${l}</button>
            `).join('')}
          </div>
        </div>

        <div id="bank-list-container">${bodyHtml}</div>
      </div>
    `;
  }

  /* ==========================================================
     VIEW 5: CALENDAR & TRACEABILITY
     ========================================================== */
  function renderCalendar(root, S) {
    const cal = S.cal;
    const summary = cal.summary || { days: {}, today: {}, current_streak: 0, longest_streak: 0, active_days: 0 };
    const daysMap = summary.days || {};

    const today = new Date();
    const todayStr = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
    const start = new Date(today);
    start.setDate(start.getDate() - 181 - start.getDay());

    const hmCells = [];
    const cursor = new Date(start);
    while (cursor <= today) {
      const ds = `${cursor.getFullYear()}-${String(cursor.getMonth() + 1).padStart(2, '0')}-${String(cursor.getDate()).padStart(2, '0')}`;
      const info = daysMap[ds];
      const cnt = info ? (info.solved_problems || info.total_submissions || 0) : 0;
      const lvl = cnt === 0 ? 0 : cnt === 1 ? 1 : cnt <= 2 ? 2 : cnt <= 4 ? 3 : 4;
      const title = info ? `${ds}：${info.solved_problems} AC / ${info.total_submissions} 提交` : `${ds}：无记录`;
      hmCells.push(`<div class="hm-cell lvl-${lvl} ${cal.selectedDate === ds ? 'selected' : ''}" data-cal-day="${ds}" title="${title}"></div>`);
      cursor.setDate(cursor.getDate() + 1);
    }

    const y = cal.year;
    const m = cal.month;
    const firstDow = new Date(y, m, 1).getDay();
    const totalDays = new Date(y, m + 1, 0).getDate();
    let monthCells = '';
    for (let i = 0; i < firstDow; i++) monthCells += `<div class="day-cell empty"></div>`;
    for (let d = 1; d <= totalDays; d++) {
      const ds = `${y}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      const info = daysMap[ds];
      const hasWork = info && info.total_submissions > 0;
      const isToday = ds === todayStr;
      const sel = ds === cal.selectedDate;
      monthCells += `
        <button class="day-cell ${hasWork ? 'has-work' : ''} ${isToday ? 'is-today' : ''} ${sel ? 'selected' : ''}" data-cal-day="${ds}">
          <span>${d}</span>
          ${hasWork ? `<span class="day-dot-count">${info.solved_problems}</span>` : ''}
        </button>
      `;
    }

    const daySubs = cal.daySubs || [];
    const timelineHtml = cal.loadingDay ? `
      <div class="judge-progress"><div class="progress-track"><div class="progress-bar-indet"></div></div></div>
    ` : daySubs.length === 0 ? `
      <div style="text-align:center;padding:64px 16px;color:var(--text-muted);font-size:13px">${cal.selectedDate} 无提交记录</div>
    ` : daySubs.map((s, idx) => `
      <div class="sub-item" data-inspect-sub-cal="${s.id}" style="animation-delay:${idx * 40}ms">
        <div style="display:flex;align-items:center;gap:12px;min-width:0">
          <span class="verdict-pill v-${s.verdict}">${s.verdict}</span>
          <div style="min-width:0">
            <div style="font-weight:750;font-size:13.5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">
              ${s.lc_num ? `${s.lc_num}. ` : ''}${escapeHtml(s.title)}
            </div>
            <div style="font-size:12px;color:var(--text-muted);margin-top:2px">
              ${s.submitted_at.slice(11)} · ${s.passed_cases}/${s.total_cases} · ${s.max_time_ms}ms${s.elapsed_sec ? ` · ${fmtSec(s.elapsed_sec)}` : ''}
            </div>
          </div>
        </div>
        <div style="display:flex;gap:6px;flex-shrink:0">
          <button class="btn btn-sm" data-inspect-sub-cal="${s.id}">代码</button>
          <button class="btn btn-sm btn-primary" data-open-problem="${escapeHtml(s.problem_id)}">重练</button>
        </div>
      </div>
    `).join('');

    root.innerHTML = `
      <div class="view-page">
        <div class="page-header">
          <h1 class="page-title">打卡与溯源</h1>
        </div>

        <div class="kpi-grid">
          <div class="kpi-card">
            <div class="kpi-lbl">连续打卡</div>
            <div class="kpi-val">${summary.current_streak || 0} <span style="font-size:13px;font-weight:600;color:var(--text-muted)">天</span></div>
          </div>
          <div class="kpi-card">
            <div class="kpi-lbl">最长连续</div>
            <div class="kpi-val">${summary.longest_streak || 0} <span style="font-size:13px;font-weight:600;color:var(--text-muted)">天</span></div>
          </div>
          <div class="kpi-card">
            <div class="kpi-lbl">HOT100 ACM</div>
            <div class="kpi-val" style="color:var(--green)">${S.stats.hot100_solved} <span style="font-size:13px;font-weight:600;color:var(--text-muted)">/ ${S.stats.hot100_total}</span></div>
          </div>
          <div class="kpi-card">
            <div class="kpi-lbl">今日提交 / AC</div>
            <div class="kpi-val">${S.stats.today_submissions || 0} <span style="font-size:13px;color:var(--green)">/ ${S.stats.today_solved || 0}</span></div>
          </div>
        </div>

        <div class="card heatmap-card">
          <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px">
            <div style="font-weight:750;font-size:13.5px">近半年活跃（${summary.active_days || 0} 天）</div>
            <div style="display:flex;align-items:center;gap:4px;font-size:11px;color:var(--text-muted)">
              少 <span class="hm-cell lvl-0"></span><span class="hm-cell lvl-1"></span><span class="hm-cell lvl-2"></span><span class="hm-cell lvl-3"></span><span class="hm-cell lvl-4"></span> 多
            </div>
          </div>
          <div class="heatmap-grid">${hmCells.join('')}</div>
        </div>

        <div class="cal-layout">
          <div class="card month-cal">
            <div class="month-head">
              <button class="btn btn-sm" id="btn-cal-prev">◀</button>
              <strong style="font-size:14.5px">${y} 年 ${m + 1} 月</strong>
              <button class="btn btn-sm" id="btn-cal-next">▶</button>
            </div>
            <div class="month-weekdays">
              <span>日</span><span>一</span><span>二</span><span>三</span><span>四</span><span>五</span><span>六</span>
            </div>
            <div class="month-days">${monthCells}</div>
          </div>

          <div class="card timeline-card">
            <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:14px">
              <div style="font-size:15px;font-weight:750">${cal.selectedDate}</div>
              <span class="pill pill-muted">${daySubs.length} 条</span>
            </div>
            ${timelineHtml}
          </div>
        </div>
      </div>
    `;
  }

  /* ==========================================================
     VIEW 6: AI SYNTHESIS & CUSTOM PROBLEM STUDIO
     ========================================================== */
  function renderStudio(root, S) {
    const st = S.studio;
    const hybrids = S.problems.filter(p => p.source === 'hybrid');
    const customs = S.problems.filter(p => p.source === 'custom');

    let content = '';
    if (st.tab === 'ai') {
      const hasKey = S.settings && S.settings.has_gemini_key;
      const hotList = S.problems.filter(p => p.source === 'hot100');

      content = `
        <div class="studio-grid">
          <div class="card" style="padding:20px">
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:14px">
              <h3 style="margin:0;font-size:15.5px">Gemini 综合出题</h3>
              ${hasKey
                ? '<span class="pill pill-easy">Key 已配置</span>'
                : '<button class="btn btn-sm" id="btn-studio-open-settings">配置 API Key</button>'}
            </div>

            <div class="form-field">
              <label>源题选择</label>
              <div class="chip-row">
                <button class="chip ${st.aiMode === 'today' ? 'active' : ''}" data-ai-mode="today">今日已刷题目</button>
                <button class="chip ${st.aiMode === 'manual' ? 'active' : ''}" data-ai-mode="manual">手动勾选 2~3 题</button>
              </div>
            </div>

            ${st.aiMode === 'manual' ? `
              <div class="form-field">
                <label>已选 ${st.selectedSeeds.length} / 3</label>
                <input class="input" id="ai-seed-search" placeholder="筛选题目..." value="${escapeHtml(st.seedSearch || '')}" style="margin-bottom:8px" />
                <div style="max-height:185px;overflow-y:auto;padding:8px;border-radius:10px;background:var(--bg-surface-2);border:1px solid var(--border-subtle)" class="chip-row">
                  ${hotList
                    .filter(p => !st.seedSearch || `${p.lc_num} ${p.title} ${p.category}`.toLowerCase().includes(st.seedSearch.toLowerCase()))
                    .slice(0, 45)
                    .map(p => `
                      <button class="chip ${st.selectedSeeds.includes(p.id) ? 'active' : ''}" data-toggle-seed="${p.id}">
                        ${p.lc_num}. ${escapeHtml(p.title)}
                      </button>
                    `).join('')}
                </div>
              </div>
            ` : ''}

            <div class="form-field">
              <label>风格要求（可选）</label>
              <input class="input" id="ai-req-input" placeholder="例如：中等偏难、图论/DP 融合..." value="${escapeHtml(st.requirement || '')}" />
            </div>

            <button class="btn btn-primary" id="btn-ai-generate" style="width:100%" ${st.generating ? 'disabled' : ''}>
              ${st.generating ? '生成并本地 g++ 验题中...' : '生成综合题'}
            </button>
          </div>

          <div class="card" style="padding:20px">
            <h3 style="margin:0 0 14px;font-size:15.5px">综合题库 (${hybrids.length})</h3>
            ${hybrids.map(p => `
              <div class="sub-item" data-open-problem="${escapeHtml(p.id)}">
                <div>
                  <div style="font-weight:750;font-size:13.5px">${escapeHtml(p.title)}</div>
                  <div style="display:flex;gap:6px;margin-top:5px">
                    <span class="pill ${diffClass(p.difficulty)}">${escapeHtml(p.difficulty)}</span>
                    ${p.solved ? '<span class="verdict-pill v-AC">AC</span>' : ''}
                  </div>
                </div>
                <button class="btn btn-sm btn-primary" data-open-problem="${escapeHtml(p.id)}">作答</button>
              </div>
            `).join('')}
          </div>
        </div>
      `;
    } else {
      content = `
        <div class="studio-grid">
          <div class="card" style="padding:20px">
            <h3 style="margin:0 0 14px;font-size:15.5px">录入自定义 ACM 题</h3>
            <div style="display:grid;grid-template-columns:2fr 1fr 1fr;gap:10px">
              <div class="form-field"><label>标题 *</label><input class="input" id="cp-title" placeholder="题目标题" /></div>
              <div class="form-field"><label>分类</label><input class="input" id="cp-cat" value="自定义题" /></div>
              <div class="form-field">
                <label>难度</label>
                <select class="select" id="cp-diff"><option>简单</option><option selected>中等</option><option>困难</option></select>
              </div>
            </div>
            <div class="form-field"><label>题面 *</label><textarea class="textarea" id="cp-stmt" rows="3"></textarea></div>
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px">
              <div class="form-field"><label>输入格式</label><textarea class="textarea" id="cp-in" rows="2"></textarea></div>
              <div class="form-field"><label>输出格式</label><textarea class="textarea" id="cp-out" rows="2"></textarea></div>
            </div>

            <div class="form-field">
              <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px">
                <label style="margin:0">测试用例</label>
                <button class="btn btn-sm" id="btn-cp-add-case">+ 添加</button>
              </div>
              <div id="cp-cases-list">
                ${st.customCases.map((tc, i) => `
                  <div style="display:grid;grid-template-columns:1fr 1fr auto;gap:8px;margin-bottom:8px">
                    <textarea class="textarea cp-case-in" data-idx="${i}" rows="2" placeholder="输入 #${i + 1}">${escapeHtml(tc.input)}</textarea>
                    <textarea class="textarea cp-case-out" data-idx="${i}" rows="2" placeholder="输出 #${i + 1}">${escapeHtml(tc.output)}</textarea>
                    <button class="btn btn-sm btn-danger" data-rm-case="${i}" ${st.customCases.length <= 1 ? 'disabled' : ''}>✕</button>
                  </div>
                `).join('')}
              </div>
            </div>

            <div class="form-field"><label>思路笔记（可选）</label><textarea class="textarea" id="cp-intuition" rows="2"></textarea></div>
            <div class="form-field"><label>参考代码（可选，保存时自动 g++ 验题）</label><textarea class="textarea" id="cp-code" rows="4"></textarea></div>

            <button class="btn btn-primary" id="btn-cp-save" style="width:100%">保存题目</button>
          </div>

          <div class="card" style="padding:20px">
            <h3 style="margin:0 0 14px;font-size:15.5px">自建题库 (${customs.length})</h3>
            ${customs.length === 0 ? `<div style="color:var(--text-muted);padding:32px 0;text-align:center;font-size:13px">暂无自建题目</div>` : customs.map(p => `
              <div class="sub-item">
                <div data-open-problem="${escapeHtml(p.id)}" style="flex:1;cursor:pointer">
                  <div style="font-weight:750">${escapeHtml(p.title)}</div>
                  <div style="font-size:12px;color:var(--text-muted);margin-top:2px">${escapeHtml(p.category)} · ${escapeHtml(p.difficulty)}</div>
                </div>
                <div style="display:flex;gap:6px">
                  <button class="btn btn-sm btn-primary" data-open-problem="${escapeHtml(p.id)}">作答</button>
                  <button class="btn btn-sm btn-danger" data-del-problem="${escapeHtml(p.id)}">删</button>
                </div>
              </div>
            `).join('')}
          </div>
        </div>
      `;
    }

    root.innerHTML = `
      <div class="view-page">
        <div class="page-header">
          <h1 class="page-title">综合与自建</h1>
          <div class="chip-row">
            <button class="chip ${st.tab === 'ai' ? 'active' : ''}" data-studio-tab="ai">AI 综合出题</button>
            <button class="chip ${st.tab === 'custom' ? 'active' : ''}" data-studio-tab="custom">录入自定义题</button>
          </div>
        </div>
        ${content}
      </div>
    `;
  }

  window.Views = {
    renderArena,
    renderWorkspace,
    renderFlashcards,
    renderBank,
    renderCalendar,
    renderStudio,
    renderMarkdown,
    fmtSec,
    displayTitle,
  };
})();
