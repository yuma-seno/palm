import fs from 'node:fs'
const base = 'file:///tmp/atomaton-workspace/design2/out'
const font = fs.readFileSync('/tmp/atomaton-workspace/design2/font.css', 'utf8')

const phones = [
  ['01', 'ホーム', 'palm-home.png'],
  ['02', 'パスキーの説明', 'palm-home-passkey.png'],
  ['03', 'ホーム（ログイン後）', 'palm-home-me.png'],
  ['04', '参加', 'palm-join.png'],
  ['05', '席を選ぶ', 'palm-seat.png'],
  ['06', '着席', 'palm-wait.png'],
  ['07', '対局', 'palm-table.png'],
  ['08', 'チェック（賭けなし）', 'palm-table-check.png'],
  ['09', 'レイズ', 'palm-table-raise.png'],
  ['10', '手札と役', 'palm-table-peek.png'],
  ['11', '番を待つ', 'palm-table-wait.png'],
  ['12', 'ショーダウン', 'palm-showdown.png'],
  ['13', '成績', 'palm-stats.png'],
  ['14', '項目の説明', 'palm-stats-info.png'],
]
const dealers = [
  ['15', 'ディーラー（待機）', 'palm-dealer-wait.png'],
  ['16', 'ディーラー（ハンド中）', 'palm-dealer.png'],
]

const W = 1300, CW = 260, CH = 563, GX = 24, GY = 26
const x0 = (W - 4 * CW - 3 * GX) / 2
const rowY = (r) => 250 + r * (CH + 34 + GY)

const caption = (n, label, x, y, w) =>
  `<div style="position:absolute;left:${x}px;top:${y}px;width:${w}px;font-size:12px;letter-spacing:0.06em;color:#F2F0EA"><span style="color:#7A7A80;margin-right:8px">${n}</span>${label}</div>`

let cells = ''
phones.forEach(([n, label, file], i) => {
  const col = i % 4, row = Math.floor(i / 4)
  const x = x0 + col * (CW + GX), y = rowY(row)
  cells += `<div style="position:absolute;left:${x}px;top:${y}px;width:${CW}px;height:${CH}px"><img src="${base}/${file}" style="width:${CW}px;height:${CH}px;border-radius:6px"></div>` +
    caption(n, label, x, y + CH + 12, CW)
})

// the dealer screens are landscape and live on their own row, side by side
const dy = rowY(4), dw = 560, dh = dw * 390 / 844
const dx0 = (W - 2 * dw - 40) / 2
dealers.forEach(([n, label, file], i) => {
  const x = dx0 + i * (dw + 40), y = dy
  cells += `<div style="position:absolute;left:${x}px;top:${y}px;width:${dw}px;height:${dh}px"><img src="${base}/${file}" style="width:${dw}px;height:${dh}px;border-radius:6px"></div>` +
    caption(n, label, x, y + dh + 12, dw)
})

const H = Math.ceil(dy + dh + 52)
const html = `<!doctype html><html><head><meta charset="utf-8"><style>${font}
*{box-sizing:border-box}body{margin:0;background:#070708;font-family:Palm,'Noto Sans JP',sans-serif}
</style></head><body style="width:${W}px;height:${H}px;position:relative">
<div style="position:absolute;left:${x0}px;top:72px;font-size:11px;letter-spacing:0.22em;color:#7A7A80">PALM POKER / SCREENS</div>
<div style="position:absolute;left:${x0 - 2}px;top:118px;font-size:40px;font-weight:300;letter-spacing:-0.02em;color:#F2F0EA">画面一覧</div>
<div style="position:absolute;left:${x0}px;top:186px;font-size:13px;color:#9A999E">自分の席の画面と、卓の中央の画面</div>
${cells}
</body></html>`
fs.writeFileSync('/tmp/atomaton-workspace/design2/sheet.html', html)
console.log('sheet written', W, H)
