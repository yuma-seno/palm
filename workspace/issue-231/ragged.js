(() => {
  const out = []
  for (const el of document.querySelectorAll('.screen *')) {
    const r = el.getBoundingClientRect()
    if (r.width === 0 || r.height === 0) continue
    const right = +(r.right).toFixed(1), left = +(r.left).toFixed(1)
    if (right > 330 || left < 30) {
      const text = (el.textContent || '').trim().slice(0, 14)
      out.push({ left, right, w: +r.width.toFixed(1), t: +r.top.toFixed(1), tag: el.tagName.toLowerCase(), text })
    }
  }
  return out.filter((e) => e.tag !== 'svg').slice(0, 40)
})()
