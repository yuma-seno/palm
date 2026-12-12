(() => {
  const col = [...document.querySelectorAll('div')].find((d) => getComputedStyle(d).overflowY === 'auto')
  const dialog = document.querySelector('[role="dialog"]')
  const face = dialog && dialog.lastElementChild
  const rect = (el) => { const r = el.getBoundingClientRect(); return { top: +r.top.toFixed(2), bottom: +r.bottom.toFixed(2), height: +r.height.toFixed(2) } }
  const before = { dialog: rect(dialog), face: rect(face) }
  const inColumn = col.contains(dialog)
  col.scrollTop = col.scrollHeight
  const after = { dialog: rect(dialog), face: rect(face), scrollTop: col.scrollTop }
  return { viewport: [innerWidth, innerHeight], inColumn, before, after }
})()
