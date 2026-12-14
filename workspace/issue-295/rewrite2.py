import json, re, pathlib, sys

flat = json.loads(pathlib.Path('/tmp/atomaton-workspace/ja-flat.json').read_text())
rev = {}
for k, v in flat.items():
    if '{{' in v:
        continue
    rev.setdefault(v, k)

for f in sys.argv[1:]:
    p = pathlib.Path(f)
    s = p.read_text()
    out = []
    changed = 0
    for line in s.splitlines(keepends=True):
        if line.lstrip().startswith('import '):
            out.append(line); continue
        def repl(m):
            global changed
            lit = m.group(1)
            if lit in rev:
                changed += 1
                return 'ja.' + rev[lit]
            return m.group(0)
        out.append(re.sub(r"'((?:[^'\\]|\\.)*)'", repl, line))
    p.write_text(''.join(out))
    print(f, changed)
