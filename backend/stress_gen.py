"""
Deterministic Large-Scale OJ Stress Test Generator for all 102 HOT 100 + Hybrid ACM problems.

Generates 2 realistic high-scale / adversarial inputs per problem so brute-force
O(n^2)/O(n^3)/exponential solutions get honest TLE/WA just like a real interview OJ,
while keeping the Git repository lightweight (<1 MB). Expected outputs are computed
once locally by running the verified reference C++17 solution and cached in SQLite.
"""

import random
import string


def _make_balanced_tree_tokens(n: int, rng: random.Random, lo=-1000, hi=1000, distinct=False):
    if distinct:
        vals = rng.sample(range(lo, max(hi, lo + n + 100)), n)
    else:
        vals = [rng.randint(lo, hi) for _ in range(n)]
    # Mix ~15% sparse nulls in deeper levels while preserving valid level-order BFS decoding
    tokens = [str(vals[0])]
    q = [0]
    idx = 1
    while q and idx < n:
        q.pop(0)
        for _ in range(2):
            if idx >= n:
                break
            if len(q) > 2 and rng.random() < 0.12:
                tokens.append("null")
            else:
                tokens.append(str(vals[idx]))
                q.append(idx)
                idx += 1
    while tokens and tokens[-1] == "null":
        tokens.pop()
    return tokens


def _make_bst_tokens(n: int, rng: random.Random, valid=True):
    # Build balanced BST from sorted array [1..n] -> level order
    arr = list(range(1, n + 1))
    # Represent recursively then BFS
    nodes = []  # (val, left_idx, right_idx)

    def build(l, r):
        if l > r:
            return -1
        m = (l + r) // 2
        idx = len(nodes)
        nodes.append([arr[m], -1, -1])
        nodes[idx][1] = build(l, m - 1)
        nodes[idx][2] = build(m + 1, r)
        return idx

    root = build(0, n - 1)
    if not valid and n >= 5:
        # Break BST deep in subtree (subtle violation that naive root-only checks miss!)
        nodes[n // 2][0] = 0
    tokens = []
    q = [root]
    while q:
        u = q.pop(0)
        if u == -1:
            tokens.append("null")
        else:
            tokens.append(str(nodes[u][0]))
            q.append(nodes[u][1])
            q.append(nodes[u][2])
    while tokens and tokens[-1] == "null":
        tokens.pop()
    return tokens


def _make_preorder_inorder(n: int, rng: random.Random):
    # Iterative random-ish balanced tree with distinct values 1..n
    vals = list(range(1, n + 1))
    rng.shuffle(vals)
    left = [-1] * n
    right = [-1] * n
    # Complete binary tree structure for O(log n) depth (no stack overflow)
    for i in range(n):
        if 2 * i + 1 < n:
            left[i] = 2 * i + 1
        if 2 * i + 2 < n:
            right[i] = 2 * i + 2

    pre, ino = [], []
    # Iterative preorder
    stk = [0]
    while stk:
        u = stk.pop()
        pre.append(vals[u])
        if right[u] != -1:
            stk.append(right[u])
        if left[u] != -1:
            stk.append(left[u])
    # Iterative inorder
    stk = []
    cur = 0
    while cur != -1 or stk:
        while cur != -1:
            stk.append(cur)
            cur = left[cur]
        cur = stk.pop()
        ino.append(vals[cur])
        cur = right[cur]
    return pre, ino


def generate_stress_inputs(pid: str) -> list:
    """Return list of 2 deterministic large/adversarial stdin strings for the given problem ID."""
    rng = random.Random(f"hot100-stress-v1-{pid}")
    out = []

    # ==================== PACK 1: Basic / Array / Matrix ====================
    if pid == "LC-1":
        # Two Sum: n=150000, answer at very end -> crushes O(n^2) even under GCC -O2 AVX2!
        for n in (80000, 150000):
            arr = [rng.randint(-100000, 100000) * 2 for _ in range(n)]
            a, b = n - 2, n - 1
            arr[a] = 1000001
            arr[b] = 2000003
            target = arr[a] + arr[b]
            out.append(f"{n} {target}\n" + " ".join(map(str, arr)) + "\n")

    elif pid == "LC-49":
        # Group Anagrams: 12000 words of len 8-12
        bases = ["".join(rng.choices("abcdefghij", k=rng.randint(6, 10))) for _ in range(300)]
        for n in (6000, 12000):
            words = []
            for _ in range(n):
                w = list(rng.choice(bases))
                rng.shuffle(w)
                words.append("".join(w))
            out.append(f"{n}\n" + " ".join(words) + "\n")

    elif pid == "LC-128":
        # Longest Consecutive: n=60000 with long streak + duplicates
        for n in (30000, 60000):
            streak = list(range(50000, 50000 + n // 2))
            noise = [rng.randint(-1000000, 1000000) for _ in range(n - len(streak))]
            arr = streak + noise
            rng.shuffle(arr)
            out.append(f"{len(arr)}\n" + " ".join(map(str, arr)) + "\n")

    elif pid == "LC-283":
        for n in (30000, 60000):
            arr = [0 if rng.random() < 0.35 else rng.randint(-1000, 1000) for _ in range(n)]
            out.append(f"{n}\n" + " ".join(map(str, arr)) + "\n")

    elif pid == "LC-11":
        for n in (80000, 150000):
            arr = [rng.randint(0, 10000) for _ in range(n)]
            out.append(f"{n}\n" + " ".join(map(str, arr)) + "\n")

    elif pid == "LC-15":
        # 3Sum: n=1000 kills O(n^3) completely while O(n^2) runs in ~20ms
        for n in (600, 1200):
            arr = [rng.randint(-400, 400) for _ in range(n)]
            out.append(f"{n}\n" + " ".join(map(str, arr)) + "\n")

    elif pid == "LC-42":
        # Trapping Rain Water: n=150000 crushes O(n^2)
        for n in (80000, 150000):
            arr = [rng.randint(0, 10000) for _ in range(n)]
            out.append(f"{n}\n" + " ".join(map(str, arr)) + "\n")

    elif pid == "LC-3":
        # Longest Substring Without Repeating: len=60000
        alpha = string.ascii_letters + string.digits
        for n in (30000, 60000):
            s = "".join(rng.choices(alpha, k=n))
            out.append(s + "\n")

    elif pid == "LC-438":
        for n, m in ((25000, 80), (50000, 200)):
            p = "".join(rng.choices("abcdefgh", k=m))
            s_parts = []
            while sum(len(x) for x in s_parts) < n:
                if rng.random() < 0.1:
                    w = list(p)
                    rng.shuffle(w)
                    s_parts.append("".join(w))
                else:
                    s_parts.append("".join(rng.choices("abcdefgh", k=50)))
            s = "".join(s_parts)[:n]
            out.append(f"{s}\n{p}\n")

    elif pid == "LC-560":
        # Subarray Sum Equals K: n=120000 crushes O(n^2)
        for n in (60000, 120000):
            arr = [rng.randint(-5, 5) for _ in range(n)]
            k = rng.randint(-10, 10)
            out.append(f"{n} {k}\n" + " ".join(map(str, arr)) + "\n")

    elif pid == "LC-239":
        # Sliding Window Max: n=120000, k=40000 crushes O(nk) instantly!
        for n, k in ((60000, 20000), (120000, 40000)):
            arr = [rng.randint(-10000, 10000) for _ in range(n)]
            out.append(f"{n} {k}\n" + " ".join(map(str, arr)) + "\n")

    elif pid == "LC-76":
        # Minimum Window Substring: n=60000, m=50
        alpha = string.ascii_letters
        for n, m in ((30000, 40), (60000, 80)):
            s = "".join(rng.choices(alpha, k=n))
            t = "".join(rng.choices(alpha, k=m))
            out.append(f"{s}\n{t}\n")

    elif pid == "LC-53":
        for n in (40000, 80000):
            arr = [rng.randint(-10000, 10000) for _ in range(n)]
            out.append(f"{n}\n" + " ".join(map(str, arr)) + "\n")

    elif pid == "LC-56":
        for n in (20000, 40000):
            lines = [str(n)]
            for _ in range(n):
                l = rng.randint(0, 50000)
                r = l + rng.randint(0, 30)
                lines.append(f"{l} {r}")
            out.append("\n".join(lines) + "\n")

    elif pid == "LC-189":
        for n in (40000, 80000):
            k = rng.randint(1, 200000)
            arr = [rng.randint(-100000, 100000) for _ in range(n)]
            out.append(f"{n} {k}\n" + " ".join(map(str, arr)) + "\n")

    elif pid == "LC-238":
        # Product Except Self: keep product inside 32-bit int!
        for n in (30000, 60000):
            arr = [rng.choice([-1, 1]) for _ in range(n)]
            for idx in rng.sample(range(n), 18):
                arr[idx] = rng.choice([-2, 2])
            out.append(f"{n}\n" + " ".join(map(str, arr)) + "\n")

    elif pid == "LC-41":
        # First Missing Positive: n=80000
        for n in (40000, 80000):
            arr = list(range(1, n + 1))
            miss = rng.randint(n // 3, n - 5)
            arr[miss - 1] = -999
            rng.shuffle(arr)
            out.append(f"{n}\n" + " ".join(map(str, arr)) + "\n")

    elif pid == "LC-73":
        for m, n in ((120, 120), (200, 200)):
            lines = [f"{m} {n}"]
            for _ in range(m):
                row = [0 if rng.random() < 0.015 else rng.randint(1, 99) for _ in range(n)]
                lines.append(" ".join(map(str, row)))
            out.append("\n".join(lines) + "\n")

    elif pid == "LC-54":
        for m, n in ((120, 150), (200, 200)):
            lines = [f"{m} {n}"]
            for i in range(m):
                lines.append(" ".join(str(rng.randint(-100, 100)) for _ in range(n)))
            out.append("\n".join(lines) + "\n")

    elif pid == "LC-48":
        for n in (120, 200):
            lines = [str(n)]
            for _ in range(n):
                lines.append(" ".join(str(rng.randint(-1000, 1000)) for _ in range(n)))
            out.append("\n".join(lines) + "\n")

    elif pid == "LC-240":
        for m, n, present in ((250, 250, True), (350, 350, False)):
            mat = [[i * 1000 + j * 3 for j in range(n)] for i in range(m)]
            target = mat[m - 1][0] if present else (mat[m // 2][n // 2] + 1)
            lines = [f"{m} {n} {target}"]
            for row in mat:
                lines.append(" ".join(map(str, row)))
            out.append("\n".join(lines) + "\n")

    # ==================== PACK 2: Linked Lists & Binary Trees ====================
    elif pid == "LC-160":
        for la, lb, lc in ((12000, 15000, 8000), (15000, 15000, 0)):
            a = [rng.randint(1, 100000) for _ in range(la)]
            b = [rng.randint(1, 100000) for _ in range(lb)]
            c = [rng.randint(1, 100000) for _ in range(lc)]
            s = f"{la} {lb} {lc}\n" + " ".join(map(str, a)) + "\n" + " ".join(map(str, b)) + "\n"
            if lc > 0:
                s += " ".join(map(str, c)) + "\n"
            out.append(s)

    elif pid == "LC-206":
        for n in (20000, 40000):
            arr = [rng.randint(-10000, 10000) for _ in range(n)]
            out.append(f"{n}\n" + " ".join(map(str, arr)) + "\n")

    elif pid == "LC-234":
        for pal in (True, False):
            half = [rng.randint(0, 9) for _ in range(15000)]
            arr = half + half[::-1]
            if not pal:
                arr[7500] = (arr[7500] + 1) % 10
            out.append(f"{len(arr)}\n" + " ".join(map(str, arr)) + "\n")

    elif pid in ("LC-141", "LC-142"):
        for pos in (12345, -1):
            n = 25000
            arr = [rng.randint(-10000, 10000) for _ in range(n)]
            out.append(f"{n} {pos}\n" + " ".join(map(str, arr)) + "\n")

    elif pid == "LC-21":
        for n, m in ((15000, 15000), (25000, 20000)):
            a = sorted(rng.randint(-100000, 100000) for _ in range(n))
            b = sorted(rng.randint(-100000, 100000) for _ in range(m))
            out.append(f"{n} {m}\n" + " ".join(map(str, a)) + "\n" + " ".join(map(str, b)) + "\n")

    elif pid == "LC-2":
        # Long carry chains of 9s
        out.append("100 100\n" + " ".join(["9"] * 100) + "\n" + " ".join(["9"] * 100) + "\n")
        a = [rng.randint(0, 9) for _ in range(99)] + [9]
        b = [rng.randint(0, 9) for _ in range(98)] + [8]
        out.append(f"{len(a)} {len(b)}\n" + " ".join(map(str, a)) + "\n" + " ".join(map(str, b)) + "\n")

    elif pid == "LC-19":
        for n, k in ((25000, 12345), (30000, 30000)):
            arr = [rng.randint(1, 1000) for _ in range(n)]
            out.append(f"{n} {k}\n" + " ".join(map(str, arr)) + "\n")

    elif pid == "LC-24":
        for n in (20000, 30001):
            arr = [rng.randint(1, 1000) for _ in range(n)]
            out.append(f"{n}\n" + " ".join(map(str, arr)) + "\n")

    elif pid == "LC-25":
        for n, k in ((25000, 7), (30000, 13)):
            arr = [rng.randint(1, 1000) for _ in range(n)]
            out.append(f"{n} {k}\n" + " ".join(map(str, arr)) + "\n")

    elif pid == "LC-138":
        for n in (5000, 10000):
            lines = [str(n)]
            for _ in range(n):
                v = rng.randint(-10000, 10000)
                r = -1 if rng.random() < 0.2 else rng.randint(0, n - 1)
                lines.append(f"{v} {r}")
            out.append("\n".join(lines) + "\n")

    elif pid == "LC-148":
        # Sort List: n=30000 kills O(n^2)!
        for n in (15000, 30000):
            arr = [rng.randint(-100000, 100000) for _ in range(n)]
            out.append(f"{n}\n" + " ".join(map(str, arr)) + "\n")

    elif pid == "LC-23":
        # Merge K Lists: k=200, total=30000 kills O(k^2 * avg)
        for k, sz in ((100, 150), (200, 150)):
            lines = [str(k)]
            for _ in range(k):
                row = sorted(rng.randint(-50000, 50000) for _ in range(sz))
                lines.append(f"{sz} " + " ".join(map(str, row)))
            out.append("\n".join(lines) + "\n")

    elif pid == "LC-146":
        # LRU Cache: cap=500, q=30000 kills O(cap) scan!
        for cap, q in ((300, 15000), (600, 30000)):
            lines = [f"{cap} {q}"]
            for _ in range(q):
                if rng.random() < 0.55:
                    lines.append(f"put {rng.randint(1, cap * 2)} {rng.randint(1, 100000)}")
                else:
                    lines.append(f"get {rng.randint(1, cap * 2)}")
            out.append("\n".join(lines) + "\n")

    elif pid in ("LC-94", "LC-104", "LC-226", "LC-543", "LC-102", "LC-199", "LC-114", "LC-124"):
        for n in (5000, 12000):
            toks = _make_balanced_tree_tokens(n, rng, -500, 500)
            out.append(f"{len(toks)}\n" + " ".join(toks) + "\n")

    elif pid == "LC-101":
        # Symmetric binary tree (large true + large subtle false)
        for sym in (True, False):
            # Perfect tree depth 11 (2047 nodes)
            toks = ["1"]
            for lv in range(1, 11):
                half = [str(rng.randint(1, 99)) for _ in range(1 << (lv - 1))]
                row = half + half[::-1]
                if not sym and lv == 10:
                    row[-3] = "999"
                toks.extend(row)
            out.append(f"{len(toks)}\n" + " ".join(toks) + "\n")

    elif pid == "LC-108":
        for n in (5000, 12000):
            arr = sorted(rng.sample(range(-100000, 100000), n))
            out.append(f"{n}\n" + " ".join(map(str, arr)) + "\n")

    elif pid == "LC-98":
        for valid in (True, False):
            toks = _make_bst_tokens(8191, rng, valid=valid)
            out.append(f"{len(toks)}\n" + " ".join(toks) + "\n")

    elif pid == "LC-230":
        for n, k in ((4095, 2048), (8191, 6000)):
            toks = _make_bst_tokens(n, rng, valid=True)
            out.append(f"{len(toks)} {k}\n" + " ".join(toks) + "\n")

    elif pid == "LC-105":
        for n in (4000, 10000):
            pre, ino = _make_preorder_inorder(n, rng)
            out.append(f"{n}\n" + " ".join(map(str, pre)) + "\n" + " ".join(map(str, ino)) + "\n")

    elif pid == "LC-437":
        # Path Sum III: n=6000 kills O(n^2) on deeper trees while O(n) prefix sum flies!
        for n in (3000, 6000):
            toks = _make_balanced_tree_tokens(n, rng, -5, 5)
            out.append(f"{len(toks)} 5\n" + " ".join(toks) + "\n")

    elif pid == "LC-236":
        for n in (5000, 12000):
            toks = _make_balanced_tree_tokens(n, rng, 1, n * 3, distinct=True)
            real_vals = [t for t in toks if t != "null"]
            p, q = rng.sample(real_vals, 2)
            out.append(f"{len(toks)} {p} {q}\n" + " ".join(toks) + "\n")

    # ==================== PACK 3: Graph / Backtracking / Binary Search / Stack ====================
    elif pid == "LC-200":
        for m, n in ((150, 150), (220, 220)):
            lines = [f"{m} {n}"]
            for _ in range(m):
                lines.append("".join("1" if rng.random() < 0.45 else "0" for _ in range(n)))
            out.append("\n".join(lines) + "\n")

    elif pid == "LC-994":
        for m, n in ((120, 120), (200, 200)):
            lines = [f"{m} {n}"]
            for i in range(m):
                row = []
                for j in range(n):
                    if i == 0 and j == 0:
                        row.append("2")
                    else:
                        r = rng.random()
                        row.append("0" if r < 0.15 else ("2" if r < 0.16 else "1"))
                lines.append(" ".join(row))
            out.append("\n".join(lines) + "\n")

    elif pid == "LC-207":
        # Course Schedule: n=20000, m=40000 (1 valid DAG, 1 with deep cycle)
        for cyclic in (False, True):
            n, m = 15000, 35000
            perm = list(range(n))
            rng.shuffle(perm)
            edges = set()
            while len(edges) < m:
                i = rng.randint(0, n - 2)
                j = rng.randint(i + 1, min(n - 1, i + 200))
                edges.add((perm[j], perm[i]))  # b=perm[i] -> a=perm[j]
            edge_list = list(edges)
            if cyclic:
                edge_list.append((perm[0], perm[n - 1]))
            lines = [f"{n} {len(edge_list)}"] + [f"{a} {b}" for a, b in edge_list]
            out.append("\n".join(lines) + "\n")

    elif pid == "LC-208":
        for q in (12000, 25000):
            words = ["".join(rng.choices("abcdef", k=rng.randint(3, 12))) for _ in range(2000)]
            lines = [str(q)]
            for _ in range(q):
                w = rng.choice(words)
                r = rng.random()
                if r < 0.4:
                    lines.append(f"insert {w}")
                elif r < 0.7:
                    lines.append(f"search {w}")
                else:
                    lines.append(f"startsWith {w[:rng.randint(1, len(w))]}")
            out.append("\n".join(lines) + "\n")

    elif pid == "LC-46":
        out.append("6\n1 2 3 4 5 6\n")
        out.append("7\n-3 -2 -1 0 1 2 3\n")

    elif pid == "LC-78":
        out.append("10\n1 2 3 4 5 6 7 8 9 10\n")
        out.append("11\n-5 -4 -3 -2 -1 0 1 2 3 4 5\n")

    elif pid == "LC-17":
        out.append("23456\n")
        out.append("79234\n")

    elif pid == "LC-39":
        out.append("6 18\n2 3 5 7 9 11\n")
        out.append("7 22\n3 4 5 6 8 10 13\n")

    elif pid == "LC-22":
        out.append("7\n")
        out.append("8\n")

    elif pid == "LC-79":
        # Adversarial backtracking 6x6 grid of mostly 'A' with 'B' at end
        out.append("6 6\nAAAAAA\nAAAAAA\nAAAAAA\nAAAAAA\nAAAAAA\nAAAAAB\nAAAAAAAAAAAAB\n")
        out.append("6 6\nAAAAAA\nAAAAAA\nAAAAAA\nAAAAAA\nAAAAAA\nAAAAAA\nAAAAAAAAAAAAB\n")

    elif pid == "LC-131":
        out.append("aabbaaab\n")
        out.append("ababaababa\n")

    elif pid == "LC-51":
        out.append("7\n")
        out.append("8\n")

    elif pid == "LC-35":
        for n in (50000, 100000):
            arr = sorted(rng.sample(range(-1000000, 1000000), n))
            t = rng.randint(-1000000, 1000000)
            out.append(f"{n} {t}\n" + " ".join(map(str, arr)) + "\n")

    elif pid == "LC-74":
        for m, n, hit in ((250, 250, True), (350, 350, False)):
            mat = [[(i * n + j) * 2 for j in range(n)] for i in range(m)]
            t = mat[m - 2][n - 3] if hit else mat[m // 2][n // 2] + 1
            lines = [f"{m} {n} {t}"] + [" ".join(map(str, r)) for r in mat]
            out.append("\n".join(lines) + "\n")

    elif pid == "LC-34":
        for n in (50000, 100000):
            arr = sorted(rng.randint(0, 3000) for _ in range(n))
            t = arr[n // 2] if n == 50000 else 9999
            out.append(f"{n} {t}\n" + " ".join(map(str, arr)) + "\n")

    elif pid == "LC-33":
        for n in (50000, 100000):
            arr = sorted(rng.sample(range(-1000000, 1000000), n))
            piv = rng.randint(1, n - 1)
            rot = arr[piv:] + arr[:piv]
            t = rot[rng.randint(0, n - 1)] if n == 50000 else 1000001
            out.append(f"{n} {t}\n" + " ".join(map(str, rot)) + "\n")

    elif pid == "LC-153":
        for n in (50000, 100000):
            arr = sorted(rng.sample(range(-1000000, 1000000), n))
            piv = rng.randint(1, n - 1)
            rot = arr[piv:] + arr[:piv]
            out.append(f"{n}\n" + " ".join(map(str, rot)) + "\n")

    elif pid == "LC-4":
        for m, n in ((30000, 30001), (50000, 50000)):
            a = sorted(rng.randint(-1000000, 1000000) for _ in range(m))
            b = sorted(rng.randint(-1000000, 1000000) for _ in range(n))
            out.append(f"{m} {n}\n" + " ".join(map(str, a)) + "\n" + " ".join(map(str, b)) + "\n")

    elif pid == "LC-20":
        for valid in (True, False):
            half = [rng.choice("([{") for _ in range(25000)]
            mp = {"(": ")", "[": "]", "{": "}"}
            rev = [mp[c] for c in reversed(half)]
            if not valid:
                rev[12345] = ")" if rev[12345] != ")" else "]"
            out.append("".join(half + rev) + "\n")

    elif pid == "LC-155":
        for q in (20000, 40000):
            lines = [str(q)]
            sz = 0
            for _ in range(q):
                if sz == 0 or rng.random() < 0.55:
                    lines.append(f"push {rng.randint(-100000, 100000)}")
                    sz += 1
                else:
                    r = rng.random()
                    if r < 0.35:
                        lines.append("pop")
                        sz -= 1
                    elif r < 0.65:
                        lines.append("top")
                    else:
                        lines.append("getMin")
            out.append("\n".join(lines) + "\n")

    elif pid == "LC-394":
        out.append("2[3[a2[bc]]4[de]]5[f2[gh]]\n")
        out.append("10[3[ab2[cd]]2[ef3[g]]]\n")

    elif pid == "LC-739":
        # Daily Temperatures: strictly flat/decreasing then spike -> classic O(n^2) killer!
        n1 = 120000
        a1 = [30] * (n1 - 1) + [100]
        out.append(f"{n1}\n" + " ".join(map(str, a1)) + "\n")
        n2 = 120000
        a2 = [rng.randint(30, 100) for _ in range(n2)]
        out.append(f"{n2}\n" + " ".join(map(str, a2)) + "\n")

    elif pid == "LC-84":
        # Largest Rectangle in Histogram: n=140000 crushes O(n^2)!
        n1 = 120000
        a1 = [1000] * n1
        out.append(f"{n1}\n" + " ".join(map(str, a1)) + "\n")
        n2 = 140000
        a2 = [rng.randint(0, 10000) for _ in range(n2)]
        out.append(f"{n2}\n" + " ".join(map(str, a2)) + "\n")

    # ==================== PACK 4: Heap / Greedy / DP / Multi-D DP / Tricks / Hybrid ====================
    elif pid == "LC-215":
        for n in (40000, 80000):
            k = rng.randint(1, n)
            arr = [rng.randint(-10000, 10000) for _ in range(n)]
            out.append(f"{n} {k}\n" + " ".join(map(str, arr)) + "\n")

    elif pid == "LC-347":
        # Ensure unique frequency cutoff at k!
        for n, k in ((30000, 50), (60000, 100)):
            arr = []
            for v in range(1, k + 1):
                arr.extend([v] * (200 + v))
            while len(arr) < n:
                arr.append(rng.randint(k + 1, k + 5000))
            rng.shuffle(arr)
            out.append(f"{len(arr)} {k}\n" + " ".join(map(str, arr)) + "\n")

    elif pid == "LC-295":
        # MedianFinder: q=25000 kills O(q^2) sorting on every query!
        for q in (12000, 25000):
            lines = [str(q), f"addNum {rng.randint(-10000, 10000)}"]
            for _ in range(q - 1):
                if rng.random() < 0.65:
                    lines.append(f"addNum {rng.randint(-100000, 100000)}")
                else:
                    lines.append("findMedian")
            out.append("\n".join(lines) + "\n")

    elif pid == "LC-121":
        for n in (40000, 80000):
            arr = [rng.randint(0, 10000) for _ in range(n)]
            out.append(f"{n}\n" + " ".join(map(str, arr)) + "\n")

    elif pid == "LC-55":
        for reachable in (True, False):
            n = 60000
            arr = [rng.randint(1, 5) for _ in range(n)]
            if not reachable:
                arr[30000:30010] = [0] * 10
            out.append(f"{n}\n" + " ".join(map(str, arr)) + "\n")

    elif pid == "LC-45":
        for n in (30000, 60000):
            arr = [rng.randint(1, 50) for _ in range(n)]
            out.append(f"{n}\n" + " ".join(map(str, arr)) + "\n")

    elif pid == "LC-763":
        for n in (30000, 60000):
            parts = []
            for seg in range(10):
                alpha = string.ascii_lowercase[seg * 2 : seg * 2 + 2]
                parts.append("".join(rng.choices(alpha, k=n // 10)))
            out.append("".join(parts) + "\n")

    elif pid == "LC-70":
        out.append("40\n")
        out.append("45\n")

    elif pid == "LC-118":
        out.append("20\n")
        out.append("30\n")

    elif pid == "LC-198":
        for n in (30000, 60000):
            arr = [rng.randint(0, 400) for _ in range(n)]
            out.append(f"{n}\n" + " ".join(map(str, arr)) + "\n")

    elif pid == "LC-279":
        out.append("9999\n")
        out.append("10000\n")

    elif pid == "LC-322":
        out.append("10 10000\n186 419 83 408 7 13 29 53 97 193\n")
        out.append("6 9999\n2 4 6 8 10 12\n")

    elif pid == "LC-139":
        # Adversarial Word Break: kills unmemoized DFS in 0.01s!
        out.append("a" * 150 + "b\n6\na aa aaa aaaa aaaaa aaaaaa\n")
        out.append("a" * 200 + "\n6\na aa aaa aaaa aaaaa aaaaaa\n")

    elif pid == "LC-300":
        # LIS: n=2500 (matches LC official limit where O(n^2) DP and O(n log n) both pass, exponential dies)
        for n in (1500, 2500):
            arr = [rng.randint(-10000, 10000) for _ in range(n)]
            out.append(f"{n}\n" + " ".join(map(str, arr)) + "\n")

    elif pid == "LC-152":
        for n in (10000, 20000):
            arr = [rng.choice([-2, -1, 0, 1, 2]) for _ in range(n)]
            out.append(f"{n}\n" + " ".join(map(str, arr)) + "\n")

    elif pid == "LC-416":
        for n in (120, 200):
            arr = [rng.randint(1, 50) for _ in range(n)]
            if sum(arr) % 2 == 1:
                arr[0] += 1
            out.append(f"{n}\n" + " ".join(map(str, arr)) + "\n")

    elif pid == "LC-32":
        for n in (30000, 60000):
            s = "".join(rng.choices("()", k=n))
            out.append(s + "\n")

    elif pid == "LC-62":
        out.append("15 15\n")
        out.append("18 17\n")

    elif pid == "LC-64":
        for m, n in ((150, 150), (220, 220)):
            lines = [f"{m} {n}"]
            for _ in range(m):
                lines.append(" ".join(str(rng.randint(0, 200)) for _ in range(n)))
            out.append("\n".join(lines) + "\n")

    elif pid == "LC-5":
        # Longest Palindromic Substring len=800 with guaranteed UNIQUE longest palindrome!
        base1 = ("abcde" * 80) + ("x" + "yz" * 25 + "y" + "x") + ("fghij" * 70)
        base2 = ("pqrst" * 90) + ("m" + "no" * 35 + "n" + "m") + ("uvwxy" * 90)
        out.append(base1 + "\n")
        out.append(base2 + "\n")

    elif pid == "LC-1143":
        for m, n in ((300, 300), (450, 450)):
            s1 = "".join(rng.choices("abcdefghij", k=m))
            s2 = "".join(rng.choices("abcdefghij", k=n))
            out.append(f"{s1}\n{s2}\n")

    elif pid == "LC-72":
        for m, n in ((250, 250), (400, 400)):
            s1 = "".join(rng.choices("abcdefgh", k=m))
            s2 = "".join(rng.choices("abcdefgh", k=n))
            out.append(f"{s1}\n{s2}\n")

    elif pid == "LC-136":
        for half in (20000, 40000):
            vals = rng.sample(range(-100000, 100000), half + 1)
            arr = vals[:-1] * 2 + [vals[-1]]
            rng.shuffle(arr)
            out.append(f"{len(arr)}\n" + " ".join(map(str, arr)) + "\n")

    elif pid == "LC-169":
        for n in (40000, 80000):
            maj = 7777
            arr = [maj] * (n // 2 + 1) + [rng.randint(-10000, 10000) for _ in range(n - n // 2 - 1)]
            rng.shuffle(arr)
            out.append(f"{n}\n" + " ".join(map(str, arr)) + "\n")

    elif pid == "LC-75":
        for n in (40000, 80000):
            arr = [rng.randint(0, 2) for _ in range(n)]
            out.append(f"{n}\n" + " ".join(map(str, arr)) + "\n")

    elif pid == "LC-31":
        for n in (25000, 50000):
            arr = [rng.randint(0, 100) for _ in range(n)]
            out.append(f"{n}\n" + " ".join(map(str, arr)) + "\n")

    elif pid == "LC-287":
        for n in (25000, 50000):
            dup = rng.randint(1, n)
            arr = list(range(1, n + 1)) + [dup]
            rng.shuffle(arr)
            out.append(f"{len(arr)}\n" + " ".join(map(str, arr)) + "\n")

    elif pid == "HYBRID-1":
        for cyclic in (False, True):
            n, m = 15000, 35000
            dur = [rng.randint(1, 500) for _ in range(n)]
            perm = list(range(n))
            rng.shuffle(perm)
            edges = set()
            while len(edges) < m:
                i = rng.randint(0, n - 2)
                j = rng.randint(i + 1, min(n - 1, i + 180))
                edges.add((perm[i], perm[j]))
            el = list(edges)
            if cyclic:
                el.append((perm[n - 1], perm[0]))
            lines = [f"{n} {len(el)}", " ".join(map(str, dur))] + [f"{u} {v}" for u, v in el]
            out.append("\n".join(lines) + "\n")

    elif pid == "HYBRID-2":
        for n, k in ((40000, 8000), (80000, 20000)):
            arr = [rng.randint(-1000, 1000) for _ in range(n)]
            out.append(f"{n} {k}\n" + " ".join(map(str, arr)) + "\n")

    return out
