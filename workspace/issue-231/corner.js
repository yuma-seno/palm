(() => {
  const out = []
  for (const el of document.querySelectorAll('.screen *')) {
    const r = el.getBoundingClientRect()
    if (r.width === 0) continue
    if (r.right > 300 && r.top < 200) {
      out.push({ tag: el.tagName.toLowerCase(), l: +r.left.toFixed(1), r: +r.right.toFixed(1), w: +r.width.toFixed(1), t: +r.top.toFixed(1), b: +r.bottom.toFixed(1), text: (el.textContent || '').trim().slice(0, 8) })
    }
  }
  return out
})()
