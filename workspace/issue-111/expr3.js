(() => {
  const el = document.elementFromPoint(60, 60)
  const title = [...document.querySelectorAll('button')].find((b) => b.textContent.trim() === '成績')
  const inside = el === title || title.contains(el)
  const col = [...document.querySelectorAll('div')].find((d) => getComputedStyle(d).overflowY === 'auto')
  return { hit: el.tagName + ':' + (el.textContent || '').slice(0, 6), titleHit: inside, hitIsColumn: el === col }
})()
