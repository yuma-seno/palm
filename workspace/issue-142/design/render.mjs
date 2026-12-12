import { readFileSync, writeFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'

const [svgPath, outPath, scaleArg] = process.argv.slice(2)
const scale = Number(scaleArg ?? 2)
const svg = readFileSync(svgPath, 'utf8')
const box = svg.match(/viewBox="([^"]+)"/)?.[1]?.split(/\s+/).map(Number) ?? [0, 0, 390, 844]
const w = box[2]
const h = box[3]
const html = `<!doctype html><html><head><meta charset="utf-8"><style>
@font-face{font-family:"Noto Sans JP";src:url("file:///tmp/fonts/NotoSansJP_300Light.ttf");font-weight:300}
@font-face{font-family:"Noto Sans JP";src:url("file:///tmp/fonts/NotoSansJP_400Regular.ttf");font-weight:400}
@font-face{font-family:"Noto Sans JP";src:url("file:///tmp/fonts/NotoSansJP_500Medium.ttf");font-weight:500}
@font-face{font-family:"Noto Sans JP";src:url("file:///tmp/fonts/NotoSansJP_600SemiBold.ttf");font-weight:600}
@font-face{font-family:"Noto Sans JP";src:url("file:///tmp/fonts/NotoSansJP_700Bold.ttf");font-weight:700}
html,body{margin:0;padding:0;background:#070708}
svg{display:block;width:${w}px;height:${h}px}
</style></head><body>${svg}</body></html>`
writeFileSync('/tmp/atomaton-workspace/design/stage.html', html)
execFileSync(
  '/usr/bin/google-chrome',
  [
    '--headless',
    '--no-sandbox',
    '--disable-gpu',
    '--hide-scrollbars',
    '--allow-file-access-from-files',
    `--force-device-scale-factor=${scale}`,
    `--window-size=${w},${h}`,
    '--virtual-time-budget=5000',
    `--screenshot=${outPath}`,
    'file:///tmp/atomaton-workspace/design/stage.html',
  ],
  { stdio: 'pipe' },
)
console.log(outPath, w, h, scale)
