(() => {
  const el = [...document.querySelectorAll('div')].find((d) => d.textContent.startsWith('ストリート別フォールド') && d.children.length === 1)
  const r = el.getBoundingClientRect()
  const range = document.createRange()
  range.selectNodeContents(el.firstChild)
  const t = range.getBoundingClientRect()
  const cs = getComputedStyle(el)
  const card = el.parentElement.getBoundingClientRect()
  return {
    card: { top: card.top, height: card.height },
    label: { top: r.top, height: r.height, left: r.left },
    text: { top: t.top, bottom: t.bottom, height: t.height },
    style: { fontSize: cs.fontSize, lineHeight: cs.lineHeight, top: cs.top, marginTop: cs.marginTop },
  }
})()
