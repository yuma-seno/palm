// Add u()/t() to each screen's design import, since the pass above used them.
import { readFileSync, writeFileSync } from 'node:fs'

for (const path of process.argv.slice(2)) {
  let src = readFileSync(path, 'utf8')
  const needs = []
  if (/(^|[^\w.$])u\(/m.test(src)) needs.push('u')
  if (/(^|[^\w.$])t\(/m.test(src)) needs.push('t')
  if (needs.length === 0) continue
  const rel = path.startsWith('src/ui/') ? './design' : '../ui/design'
  const existing = new RegExp(`import \\{([^}]*)\\} from '(?:[./]+)/?(?:ui/)?design'`)
  const match = src.match(existing)
  if (!match) {
    src = src.replace(/^/, `import { ${needs.join(', ')} } from '${rel}'\n`)
  } else {
    const names = match[1].split(',').map((name) => name.trim()).filter(Boolean)
    const merged = [...new Set([...names, ...needs])]
    src = src.replace(match[0], `import { ${merged.join(', ')} } from '${match[0].match(/'([^']+)'/)[1]}'`)
  }
  writeFileSync(path, src)
}
