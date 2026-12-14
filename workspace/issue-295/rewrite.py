import json, re, pathlib, sys

flat = json.loads(pathlib.Path('/tmp/atomaton-workspace/ja-flat.json').read_text())
rev = {}
for k, v in flat.items():
    if '{{' in v:
        continue
    rev.setdefault(v, k)

files = sys.argv[1:]
for f in files:
    p = pathlib.Path(f)
    s = p.read_text()
    changed = []
    def repl(m):
        lit = m.group(2)
        if lit in rev:
            changed.append((lit, rev[lit]))
            return m.group(1) + 'ja.' + rev[lit] + m.group(0)[-1:]
        return m.group(0)
    # only single-quoted JS string literals standing as an assertion argument
    s2 = re.sub(r"(\b(?:toContain|toMatch|toBe|toEqual|querySelector|includes)\()'((?:[^'\\]|\\.)*)'", repl, s)
    s2 = re.sub(r"(\.contains\()'((?:[^'\\]|\\.)*)'", repl, s2)
    if s2 != s:
        p.write_text(s2)
    print('##', f, len(changed))
    for a, b in changed:
        print('   ', a, '->', b)
