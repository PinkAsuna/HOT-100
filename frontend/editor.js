/* ============================================================
   Lightweight Zero-Dependency C++17 ACM Code Editor
   (Live syntax highlighting + line numbers + Tab/Enter/Pairs)
   ============================================================ */

const CPP_KEYWORDS = new Set([
  'alignas','alignof','and','asm','auto','break','case','catch','class','const',
  'constexpr','continue','default','delete','do','else','enum','explicit','extern',
  'false','for','friend','goto','if','inline','mutable','namespace','new','noexcept',
  'nullptr','operator','private','protected','public','return','sizeof','static',
  'struct','switch','template','this','throw','true','try','typedef','typename',
  'union','using','virtual','volatile','while'
]);

const CPP_TYPES = new Set([
  'bool','char','double','float','int','long','short','signed','unsigned','void',
  'size_t','int64_t','uint64_t','string','vector','unordered_map','unordered_set',
  'map','set','multiset','queue','deque','stack','priority_queue','pair','tuple',
  'list','array','bitset','ListNode','TreeNode','Node','cin','cout','endl','ios'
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

    // Preprocessor directive at line start
    if (ch === '#' && (i === 0 || src[i - 1] === '\n')) {
      let j = i;
      while (j < n && src[j] !== '\n') j++;
      out += `<span class="tok-pre">${escapeHtml(src.slice(i, j))}</span>`;
      i = j;
      continue;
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

    // Number
    if (/[0-9]/.test(ch) && (i === 0 || !/[A-Za-z0-9_]/.test(src[i - 1]))) {
      let j = i;
      while (j < n && /[0-9a-fA-FxX.eE+-]/.test(src[j])) {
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
      if (CPP_KEYWORDS.has(word)) {
        out += `<span class="tok-kw">${word}</span>`;
      } else if (CPP_TYPES.has(word)) {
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

  setValue(val) {
    this.textarea.value = val || '';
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

    ta.addEventListener('input', () => {
      this._render();
      this.onChange(ta.value);
    });

    ta.addEventListener('scroll', () => this._syncScroll());

    ta.addEventListener('keydown', (e) => {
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
      if (e.ctrlKey && (e.key === 's' || e.key === 'S')) {
        e.preventDefault();
        this.onSave();
        return;
      }

      const start = ta.selectionStart;
      const end = ta.selectionEnd;
      const val = ta.value;

      // Tab / Shift+Tab
      if (e.key === 'Tab') {
        e.preventDefault();
        if (start === end && !e.shiftKey) {
          ta.value = val.slice(0, start) + '    ' + val.slice(end);
          ta.selectionStart = ta.selectionEnd = start + 4;
        } else {
          const lineStart = val.lastIndexOf('\n', start - 1) + 1;
          const block = val.slice(lineStart, end);
          let replaced;
          if (e.shiftKey) {
            replaced = block.replace(/^ {1,4}/gm, '');
          } else {
            replaced = block.replace(/^/gm, '    ');
          }
          ta.value = val.slice(0, lineStart) + replaced + val.slice(end);
          ta.selectionStart = lineStart;
          ta.selectionEnd = lineStart + replaced.length;
        }
        this._render();
        this.onChange(ta.value);
        return;
      }

      // Smart Enter auto-indent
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
          ta.value = val.slice(0, start) + insert + val.slice(end);
          ta.selectionStart = ta.selectionEnd = start + baseIndent.length + 5;
        } else {
          const extra = prevChar === '{' ? '    ' : '';
          const insert = '\n' + baseIndent + extra;
          ta.value = val.slice(0, start) + insert + val.slice(end);
          ta.selectionStart = ta.selectionEnd = start + insert.length;
        }
        this._render();
        this.onChange(ta.value);
        return;
      }

      // Auto-close brackets & quotes
      const pairs = { '(': ')', '[': ']', '{': '}', '"': '"', "'": "'" };
      if (pairs[e.key] && !e.ctrlKey && !e.altKey) {
        const closing = pairs[e.key];
        if (start === end && val[end] === closing && (e.key === '"' || e.key === "'")) {
          e.preventDefault();
          ta.selectionStart = ta.selectionEnd = start + 1;
          return;
        }
        if (start === end && (!val[end] || /[\s)\]},;]/.test(val[end]))) {
          e.preventDefault();
          ta.value = val.slice(0, start) + e.key + closing + val.slice(end);
          ta.selectionStart = ta.selectionEnd = start + 1;
          this._render();
          this.onChange(ta.value);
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
