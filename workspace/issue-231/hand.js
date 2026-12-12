(() => {
  const out = { h: innerHeight }
  const all = [...document.querySelectorAll('.screen *')].map((el) => ({ el, r: el.getBoundingClientRect() }))
  const lowest = all.filter(({ r }) => r.height > 40 && r.width > 40).sort((a, b) => b.r.bottom - a.r.bottom).slice(0, 6)
  out.lowest = lowest.map(({ el, r }) => ({ tag: el.tagName.toLowerCase(), bottom: +r.bottom.toFixed(1), top: +r.top.toFixed(1), left: +r.left.toFixed(1), w: +r.width.toFixed(1), h: +r.height.toFixed(1), cls: el.className || '', text: (el.textContent || '').trim().slice(0, 10) }))
  return out
})()
