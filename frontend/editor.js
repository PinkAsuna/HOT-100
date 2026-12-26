/* ============================================================
   C++17 ACM Code Editor
   - Full VS Code-style 9-token C++17 syntax highlighting
   - Built-in Undo/Redo history stack (Ctrl+Z / Ctrl+Y / Ctrl+Shift+Z)
   - Smart Enter indent, Tab/Shift+Tab, Auto-pair & Backspace-pair deletion
   ============================================================ */

const CPP_CTRL = new Set([
  'if','else','for','while','do','switch','case','default',
  'break','continue','return','goto','try','catch','throw'
]);

const CPP_KEYWORDS = new Set([
  'alignas','alignof','and','asm','auto','class','const','constexpr',
  'const_cast','decltype','delete','dynamic_cast','enum','explicit','export',
  'extern','false','final','friend','inline','mutable','namespace','new',
  'noexcept','nullptr','operator','or','override','private','protected',
  'public','reinterpret_cast','sizeof','static','static_assert','static_cast',
  'struct','template','this','true','typedef','typeid','typename','union',
  'using','virtual','volatile'
]);

const CPP_TYPES = new Set([
  'bool','char','char16_t','char32_t','double','float','int','long','short',
  'signed','unsigned','void','wchar_t','size_t','ptrdiff_t','int8_t','int16_t',
  'int32_t','int64_t','uint8_t','uint16_t','uint32_t','uint64_t','ll','ull',
  'string','string_view','vector','unordered_map','unordered_set','map','set',
  'multimap','multiset','queue','deque','stack','priority_queue','pair','tuple',
  'list','forward_list','array','bitset','function','optional','variant',
  'istream','ostream','iostream','stringstream','istringstream','ostringstream',
  'greater','less','numeric_limits','iterator','ListNode','TreeNode','Node',
  'std','ios','cin','cout','cerr','endl'
]);

const CPP_MACROS = new Set([
  'INT_MAX','INT_MIN','UINT_MAX','LONG_MAX','LONG_MIN','LLONG_MAX','LLONG_MIN',
  'ULLONG_MAX','DBL_MAX','DBL_MIN','NULL','EOF','NPOS','INF','MOD','MAXN'
]);

function escapeHtml(str) {
  return (str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function highlightCpp(code) {
  const src = code || '';
  let out = '';
  let i = 0;
  const n = src.length;

  while (i < n) {
    const ch = src[i];

    // Preprocessor directive (#include, #define, #pragma ...) even after leading spaces
    if (ch === '#') {
      let lineStart = i - 1;
      while (lineStart >= 0 && (src[lineStart] === ' ' || src[lineStart] === '\t')) lineStart--;
      if (lineStart < 0 || src[lineStart] === '\n') {
        let j = i;
        while (j < n && src[j] !== '\n') j++;
        const line = src.slice(i, j);
        // Split "#include" + "<header>" or "\"header\"" nicely
        const m = line.match(/^(#\s*[A-Za-z_]+)(\s*)(<[^>]*>|"[^"]*")?(.*)$/);
        if (m) {
          out += `<span class="tok-pre">${escapeHtml(m[1])}</span>${escapeHtml(m[2] || '')}`;
          if (m[3]) out += `<span class="tok-str">${escapeHtml(m[3])}</span>`;
          if (m[4]) out += `<span class="tok-pre">${escapeHtml(m[4])}</span>`;
        } else {
          out += `<span class="tok-pre">${escapeHtml(line)}</span>`;
        }
        i = j;
        continue;
      }
    }

    // Line comment
    if (ch === '/' && src[i + 1] === '/') {
      let j = i + 2;
      while (j < n && src[j] !== '\n') j++;
      out += `<span class="tok-com">${escapeHtml(src.slice(i, j))}</span>`;
      i = j;
      continue;
    }

    // Block comment
    if (ch === '/' && src[i + 1] === '*') {
      let j = i + 2;
      while (j + 1 < n && !(src[j] === '*' && src[j + 1] === '/')) j++;
      j = Math.min(n, j + 2);
      out += `<span class="tok-com">${escapeHtml(src.slice(i, j))}</span>`;
      i = j;
      continue;
    }

    // String or char literal
    if (ch === '"' || ch === "'") {
      const q = ch;
      let j = i + 1;
      while (j < n && src[j] !== q && src[j] !== '\n') {
        if (src[j] === '\\') j++;
        j++;
      }
      if (j < n && src[j] === q) j++;
      out += `<span class="tok-str">${escapeHtml(src.slice(i, j))}</span>`;
      i = j;
      continue;
    }

    // Number (including hex 0x..., scientific 1e9, suffixes u/ll/f)
    if (/[0-9]/.test(ch) && (i === 0 || !/[A-Za-z0-9_]/.test(src[i - 1]))) {
      let j = i;
      while (j < n && /[0-9a-fA-FxX.eEuUlLfF+-]/.test(src[j])) {
        if ((src[j] === '+' || src[j] === '-') && j > i && src[j - 1] !== 'e' && src[j - 1] !== 'E') break;
        j++;
      }
      out += `<span class="tok-num">${escapeHtml(src.slice(i, j))}</span>`;
      i = j;
      continue;
    }

    // Identifier
    if (/[A-Za-z_]/.test(ch)) {
      let j = i + 1;
      while (j < n && /[A-Za-z0-9_]/.test(src[j])) j++;
      const word = src.slice(i, j);

      // Peek ahead for '(' or '::'
      let k = j;
      while (k < n && (src[k] === ' ' || src[k] === '\t')) k++;
      const followedByParen = (k < n && src[k] === '(');
      const followedByScope = (j + 1 < n && src[j] === ':' && src[j + 1] === ':');

      if (CPP_CTRL.has(word)) {
        out += `<span class="tok-ctrl">${word}</span>`;
      } else if (CPP_KEYWORDS.has(word)) {
        out += `<span class="tok-kw">${word}</span>`;
      } else if (CPP_TYPES.has(word) || followedByScope) {
        out += `<span class="tok-type">${word}</span>`;
      } else if (CPP_MACROS.has(word) || (/^[A-Z][A-Z0-9_]{1,}$/.test(word) && !followedByParen)) {
        out += `<span class="tok-macro">${word}</span>`;
      } else if (followedByParen) {
        out += `<span class="tok-fn">${word}</span>`;
      } else if (/^[A-Z][A-Za-z0-9_]*$/.test(word)) {
        // User-defined CamelCase struct/class type (e.g., Solution, LRUCache, Trie)
        out += `<span class="tok-type">${word}</span>`;
      } else {
        out += word;
      }
      i = j;
      continue;
    }

    out += escapeHtml(ch);
    i++;
  }

  return out + '\n';
}

const ACM_SNIPPETS = {
  base: `#include <bits/stdc++.h>
using namespace std;

int main() {
    ios::sync_with_stdio(false);
    cin.tie(nullptr);

    

    return 0;
}
`,
  list: `#include <bits/stdc++.h>
using namespace std;

struct ListNode {
    int val;
    ListNode* next;
    ListNode(int x = 0) : val(x), next(nullptr) {}
};

ListNode* readList(int n) {
    ListNode dummy(0);
    ListNode* tail = &dummy;
    for (int i = 0; i < n; i++) {
        int x; cin >> x;
        tail->next = new ListNode(x);
        tail = tail->next;
    }
    return dummy.next;
}

void printList(ListNode* head) {
    if (!head) { cout << "EMPTY\\n"; return; }
    bool first = true;
    while (head) {
        if (!first) cout << ' ';
        cout << head->val;
        first = false;
        head = head->next;
    }
    cout << '\\n';
}

int main() {
    ios::sync_with_stdio(false);
    cin.tie(nullptr);

    int n;
    if (!(cin >> n)) return 0;
    ListNode* head = readList(n);
    // TODO: solve
    printList(head);
    return 0;
}
`,
  tree: `#include <bits/stdc++.h>
using namespace std;

struct TreeNode {
    int val;
    TreeNode* left;
    TreeNode* right;
    TreeNode(int x = 0) : val(x), left(nullptr), right(nullptr) {}
};

TreeNode* buildTree(const vector<string>& tok) {
    if (tok.empty() || tok[0] == "null") return nullptr;
    TreeNode* root = new TreeNode(stoi(tok[0]));
    queue<TreeNode*> q;
    q.push(root);
    int i = 1;
    while (!q.empty() && i < (int)tok.size()) {
        TreeNode* cur = q.front(); q.pop();
        if (i < (int)tok.size() && tok[i] != "null") {
            cur->left = new TreeNode(stoi(tok[i]));
            q.push(cur->left);
        }
        i++;
        if (i < (int)tok.size() && tok[i] != "null") {
            cur->right = new TreeNode(stoi(tok[i]));
            q.push(cur->right);
        }
        i++;
    }
    return root;
}

int main() {
    ios::sync_with_stdio(false);
    cin.tie(nullptr);

    int n;
    if (!(cin >> n)) return 0;
    vector<string> tok(n);
    for (int i = 0; i < n; i++) cin >> tok[i];
    TreeNode* root = buildTree(tok);
    // TODO: solve

    return 0;
}
`,
  graph: `#include <bits/stdc++.h>
using namespace std;

int main() {
    ios::sync_with_stdio(false);
    cin.tie(nullptr);

    int n, m;
    if (!(cin >> n >> m)) return 0;
    vector<vector<int>> graph(n);
    vector<int> indegree(n, 0);
    for (int i = 0; i < m; i++) {
        int a, b;
        cin >> a >> b;
        graph[b].push_back(a);
        indegree[a]++;
    }
    // TODO: BFS / DFS

    return 0;
}
`
};

class CppEditor {
  constructor(mountEl, options = {}) {
    this.mountEl = mountEl;
    this.onChange = options.onChange || (() => {});
    this.onRun = options.onRun || (() => {});
    this.onSubmit = options.onSubmit || (() => {});
    this.onSave = options.onSave || (() => {});
    this.fontSize = options.fontSize || 13.5;

    // Dedicated VS Code-grade Undo / Redo stack (never broken by programmatic Enter/Tab/Pairs!)
    this.undoStack = [];
    this.redoStack = [];
    this.lastSnap = { value: '', start: 0, end: 0 };
    this.lastInputTime = 0;
    this.maxHistory = 300;

    this.mountEl.innerHTML = `
      <div class="editor-gutter">1</div>
      <div class="editor-viewport">
        <pre class="editor-highlight" aria-hidden="true"></pre>
        <textarea class="editor-textarea" spellcheck="false" autocomplete="off" autocapitalize="off" autocorrect="off"></textarea>
      </div>
    `;
    this.gutter = this.mountEl.querySelector('.editor-gutter');
    this.highlight = this.mountEl.querySelector('.editor-highlight');
    this.textarea = this.mountEl.querySelector('.editor-textarea');

    this._bindEvents();
    this.setFontSize(this.fontSize);
  }

  setValue(val, pushHistory = false) {
    const nextVal = val || '';
    if (pushHistory && nextVal !== this.textarea.value) {
      this._pushUndo(this._currentSnap());
    } else if (!pushHistory) {
      this.undoStack = [];
      this.redoStack = [];
    }
    this.textarea.value = nextVal;
    this.lastSnap = { value: nextVal, start: 0, end: 0 };
    this._render();
  }

  getValue() {
    return this.textarea.value;
  }

  setFontSize(sz) {
    this.fontSize = Math.max(11, Math.min(20, sz));
    this.gutter.style.fontSize = this.fontSize + 'px';
    this.highlight.style.fontSize = this.fontSize + 'px';
    this.textarea.style.fontSize = this.fontSize + 'px';
  }

  _currentSnap() {
    return {
      value: this.textarea.value,
      start: this.textarea.selectionStart,
      end: this.textarea.selectionEnd,
    };
  }

  _pushUndo(snap) {
    const top = this.undoStack[this.undoStack.length - 1];
    if (top && top.value === snap.value) return;
    this.undoStack.push(snap);
    if (this.undoStack.length > this.maxHistory) this.undoStack.shift();
    this.redoStack = [];
  }

  _applyEdit(newValue, newStart, newEnd = newStart) {
    this._pushUndo(this._currentSnap());
    const prevTop = this.textarea.scrollTop;
    const prevLeft = this.textarea.scrollLeft;
    this.textarea.value = newValue;
    this.textarea.selectionStart = newStart;
    this.textarea.selectionEnd = newEnd;
    this.textarea.scrollTop = prevTop;
    this.textarea.scrollLeft = prevLeft;
    this.lastSnap = { value: newValue, start: newStart, end: newEnd };
    this.lastInputTime = 0; // force next typing burst to record a clean checkpoint
    this._render();
    this._ensureCaretVisible();
    this.onChange(newValue);
  }

  undo() {
    if (this.undoStack.length === 0) return;
    this.redoStack.push(this._currentSnap());
    const prev = this.undoStack.pop();
    const prevTop = this.textarea.scrollTop;
    const prevLeft = this.textarea.scrollLeft;
    this.textarea.value = prev.value;
    this.textarea.selectionStart = prev.start;
    this.textarea.selectionEnd = prev.end;
    this.textarea.scrollTop = prevTop;
    this.textarea.scrollLeft = prevLeft;
    this.lastSnap = { ...prev };
    this.lastInputTime = 0;
    this._render();
    this._ensureCaretVisible();
    this.onChange(prev.value);
  }

  redo() {
    if (this.redoStack.length === 0) return;
    this.undoStack.push(this._currentSnap());
    const next = this.redoStack.pop();
    const prevTop = this.textarea.scrollTop;
    const prevLeft = this.textarea.scrollLeft;
    this.textarea.value = next.value;
    this.textarea.selectionStart = next.start;
    this.textarea.selectionEnd = next.end;
    this.textarea.scrollTop = prevTop;
    this.textarea.scrollLeft = prevLeft;
    this.lastSnap = { ...next };
    this.lastInputTime = 0;
    this._render();
    this._ensureCaretVisible();
    this.onChange(next.value);
  }

  _measureTextWidth(text, font) {
    if (!this._measureCtx) {
      const c = document.createElement('canvas');
      this._measureCtx = c.getContext('2d');
    }
    if (!this._measureCtx) return text.length * (this.fontSize * 0.6);
    this._measureCtx.font = font;
    // Expand tabs to 4 spaces matching tab-size: 4
    return this._measureCtx.measureText(text.replace(/\t/g, '    ')).width;
  }

  _ensureCaretVisible() {
    const ta = this.textarea;
    if (!ta || ta.clientHeight <= 0) return;
    const pos = ta.selectionEnd;
    const val = ta.value;
    const before = val.slice(0, pos);
    const lastNl = before.lastIndexOf('\n');
    let lineIdx = 0;
    for (let i = 0; i < before.length; i++) {
      if (before.charCodeAt(i) === 10) lineIdx++;
    }
    const colText = before.slice(lastNl + 1);

    const cs = getComputedStyle(ta);
    const lineHeight = parseFloat(cs.lineHeight) || (this.fontSize * 1.6);
    const padTop = parseFloat(cs.paddingTop) || 14;
    const padLeft = parseFloat(cs.paddingLeft) || 16;

    const caretTop = padTop + lineIdx * lineHeight;
    const caretBottom = caretTop + lineHeight;
    const vMargin = lineHeight * 1.5;

    if (caretBottom + vMargin > ta.scrollTop + ta.clientHeight) {
      ta.scrollTop = Math.max(0, caretBottom + vMargin - ta.clientHeight);
    } else if (caretTop - vMargin < ta.scrollTop) {
      ta.scrollTop = Math.max(0, caretTop - vMargin);
    }

    const fontSpec = `${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
    const caretX = padLeft + this._measureTextWidth(colText, fontSpec);
    if (caretX + 48 > ta.scrollLeft + ta.clientWidth) {
      ta.scrollLeft = Math.max(0, caretX + 48 - ta.clientWidth);
    } else if (caretX - 24 < ta.scrollLeft) {
      ta.scrollLeft = Math.max(0, caretX - 24);
    }

    this._syncScroll();
  }

  _render() {
    const val = this.textarea.value;
    this.highlight.innerHTML = highlightCpp(val);
    const lines = val.split('\n').length;
    let nums = '';
    for (let i = 1; i <= lines; i++) nums += i + '\n';
    this.gutter.textContent = nums;
    this._syncScroll();
  }

  _syncScroll() {
    this.highlight.scrollTop = this.textarea.scrollTop;
    this.highlight.scrollLeft = this.textarea.scrollLeft;
    this.gutter.scrollTop = this.textarea.scrollTop;
  }

  _bindEvents() {
    const ta = this.textarea;

    ta.addEventListener('input', (e) => {
      const now = Date.now();
      const inputType = e.inputType || '';
      const isBoundary =
        now - this.lastInputTime > 380 ||
        inputType.includes('Paste') ||
        inputType.includes('Delete') ||
        inputType === 'insertLineBreak' ||
        (e.data && /[\s;{}()[\]]/.test(e.data));

      if (isBoundary && this.lastSnap.value !== ta.value) {
        this._pushUndo(this.lastSnap);
      }
      this.lastSnap = this._currentSnap();
      this.lastInputTime = now;
      this._render();
      this._ensureCaretVisible();
      this.onChange(ta.value);
    });

    ta.addEventListener('scroll', () => this._syncScroll());

    // Keep highlight/gutter in sync after arrow keys / PageUp / PageDown / Home / End
    ta.addEventListener('keyup', (e) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'PageUp', 'PageDown', 'Home', 'End'].includes(e.key)) {
        this._ensureCaretVisible();
      }
    });

    const pairs = { '(': ')', '[': ']', '{': '}', '"': '"', "'": "'" };

    ta.addEventListener('keydown', (e) => {
      const keyLower = (e.key || '').toLowerCase();

      // Ctrl+Z -> Undo
      if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && keyLower === 'z') {
        e.preventDefault();
        this.undo();
        return;
      }
      // Ctrl+Y or Ctrl+Shift+Z -> Redo
      if ((e.ctrlKey || e.metaKey) && !e.altKey && (keyLower === 'y' || (e.shiftKey && keyLower === 'z'))) {
        e.preventDefault();
        this.redo();
        return;
      }
      // Ctrl+Shift+Enter -> Submit
      if (e.ctrlKey && e.shiftKey && e.key === 'Enter') {
        e.preventDefault();
        this.onSubmit();
        return;
      }
      // Ctrl+Enter -> Run custom
      if (e.ctrlKey && e.key === 'Enter') {
        e.preventDefault();
        this.onRun();
        return;
      }
      // Ctrl+S -> Save draft
      if (e.ctrlKey && keyLower === 's') {
        e.preventDefault();
        this.onSave();
        return;
      }

      const start = ta.selectionStart;
      const end = ta.selectionEnd;
      const val = ta.value;

      // Smart Backspace:
      // 1) Delete matching empty pair () [] {} "" '' together
      // 2) If only leading spaces precede cursor on this line, jump back to previous 4-space tab stop!
      if (e.key === 'Backspace' && !e.ctrlKey && !e.altKey && start === end && start > 0) {
        const prev = val[start - 1];
        const next = val[start];
        if (pairs[prev] && pairs[prev] === next) {
          e.preventDefault();
          const newVal = val.slice(0, start - 1) + val.slice(start + 1);
          this._applyEdit(newVal, start - 1);
          return;
        }
        const lineStart = val.lastIndexOf('\n', start - 1) + 1;
        const beforeCursor = val.slice(lineStart, start);
        if (beforeCursor.length > 0 && /^ +$/.test(beforeCursor)) {
          e.preventDefault();
          const delCount = beforeCursor.length % 4 === 0 ? 4 : (beforeCursor.length % 4);
          const newVal = val.slice(0, start - delCount) + val.slice(start);
          this._applyEdit(newVal, start - delCount);
          return;
        }
      }

      // Tab / Shift+Tab
      if (e.key === 'Tab') {
        e.preventDefault();
        if (start === end && !e.shiftKey) {
          this._applyEdit(val.slice(0, start) + '    ' + val.slice(end), start + 4);
        } else {
          const lineStart = val.lastIndexOf('\n', start - 1) + 1;
          const block = val.slice(lineStart, end);
          const replaced = e.shiftKey ? block.replace(/^ {1,4}/gm, '') : block.replace(/^/gm, '    ');
          this._applyEdit(val.slice(0, lineStart) + replaced + val.slice(end), lineStart, lineStart + replaced.length);
        }
        return;
      }

      // Smart Enter auto-indent (fully undoable with Ctrl+Z!)
      if (e.key === 'Enter') {
        e.preventDefault();
        const lineStart = val.lastIndexOf('\n', start - 1) + 1;
        const curLine = val.slice(lineStart, start);
        const indentMatch = curLine.match(/^(\s*)/);
        const baseIndent = indentMatch ? indentMatch[1] : '';
        const prevChar = val[start - 1];
        const nextChar = val[end];

        if (prevChar === '{' && nextChar === '}') {
          const insert = '\n' + baseIndent + '    \n' + baseIndent;
          this._applyEdit(val.slice(0, start) + insert + val.slice(end), start + baseIndent.length + 5);
        } else {
          const extra = prevChar === '{' ? '    ' : '';
          const insert = '\n' + baseIndent + extra;
          this._applyEdit(val.slice(0, start) + insert + val.slice(end), start + insert.length);
        }
        return;
      }

      // Auto-close brackets & quotes (fully undoable with Ctrl+Z!)
      if (pairs[e.key] && !e.ctrlKey && !e.altKey) {
        const closing = pairs[e.key];
        if (start === end && val[end] === closing && (e.key === '"' || e.key === "'")) {
          e.preventDefault();
          ta.selectionStart = ta.selectionEnd = start + 1;
          return;
        }
        if (start === end && (!val[end] || /[\s)\]},;]/.test(val[end]))) {
          e.preventDefault();
          this._applyEdit(val.slice(0, start) + e.key + closing + val.slice(end), start + 1);
          return;
        }
      }

      // Skip over existing closing bracket
      if ((e.key === ')' || e.key === ']' || e.key === '}') && start === end && val[end] === e.key) {
        e.preventDefault();
        ta.selectionStart = ta.selectionEnd = start + 1;
      }
    });
  }
}

window.highlightCpp = highlightCpp;
window.escapeHtml = escapeHtml;
window.ACM_SNIPPETS = ACM_SNIPPETS;
window.CppEditor = CppEditor;
