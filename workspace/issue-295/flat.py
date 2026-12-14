import re, pathlib, json
src = pathlib.Path('src/i18n/locales/ja.ts').read_text()
flat = {}
def walk(prefix, body):
    for m in re.finditer(r"(\w+):\s*(?:'((?:[^'\\]|\\.)*)'|\{\n)", body):
        pass
# simple indentation-based parser
lines = src.splitlines()
stack = []
for line in lines:
    m = re.match(r"^(\s*)([A-Za-z_][\w]*):\s*(?:'((?:[^'\\]|\\.)*)'(,)?|\{)\s*$", line)
    if not m:
        m2 = re.match(r"^(\s*)([A-Za-z_][\w]*):\s*'((?:[^'\\]|\\.)*)',\s*$", line)
        if not m2:
            continue
        m = m2
    indent, key, val = len(m.group(1)), m.group(2), m.group(3)
    while stack and stack[-1][0] >= indent:
        stack.pop()
    path = [k for _, k in stack] + [key]
    if val is None:
        stack.append((indent, key))
    else:
        flat['.'.join(path)] = val.replace("\\'", "'")
pathlib.Path('/tmp/atomaton-workspace/ja-flat.json').write_text(json.dumps(flat, ensure_ascii=False, indent=0))
rev = {}
for k, v in flat.items():
    rev.setdefault(v, k)
pathlib.Path('/tmp/atomaton-workspace/ja-rev.json').write_text(json.dumps(rev, ensure_ascii=False, indent=0))
print(len(flat), 'keys', len(rev), 'distinct values')
