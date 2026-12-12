(() => {
  const buttons = [...document.querySelectorAll('button[aria-label$="番"]')]
  const group = document.querySelector('[role="group"]')
  const r = (el) => { const b = el.getBoundingClientRect(); return { left: +b.left.toFixed(1), top: +b.top.toFixed(1), w: +b.width.toFixed(1), h: +b.height.toFixed(1) } }
  return {
    groupLabel: group ? group.getAttribute('aria-label') : null,
    groupBox: group ? r(group) : null,
    groupParent: group ? (group.offsetParent ? group.offsetParent.className : null) : null,
    seats: buttons.map((b) => ({ label: b.getAttribute('aria-label'), box: r(b), disabled: b.disabled, positionedBy: b.offsetParent ? b.offsetParent.className || b.offsetParent.tagName : null })),
  }
})()
