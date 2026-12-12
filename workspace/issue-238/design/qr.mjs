import QRCode from '/home/runner/work/palm/palm/node_modules/qrcode/lib/index.js'
const text = 'https://palm.poker/r/7QF2'
const qr = QRCode.create(text, { errorCorrectionLevel: 'M' })
const n = qr.modules.size
const d = qr.modules.data
const size = Number(process.argv[2] ?? 122)
const m = size / n
let out = ''
for (let y = 0; y < n; y++) {
  for (let x = 0; x < n; x++) {
    if (!d[y * n + x]) continue
    out += `M${(x * m).toFixed(2)} ${(y * m).toFixed(2)}h${m.toFixed(2)}v${m.toFixed(2)}h-${m.toFixed(2)}z`
  }
}
console.error(`modules=${n} module=${m.toFixed(3)}`)
console.log(out)
