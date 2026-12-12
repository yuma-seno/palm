(() => {
  const q = (s) => document.querySelector(s)
  const rect = (el) => { if (!el) return null; const r = el.getBoundingClientRect(); return { l: +r.left.toFixed(2), t: +r.top.toFixed(2), w: +r.width.toFixed(2), h: +r.height.toFixed(2) } }
  return {
    inner: [innerWidth, innerHeight],
    stage: rect(q('.stage')),
    fit: rect(q('.fit')),
    frame: rect(q('.frame')),
    screen: rect(q('.screen')),
    u: getComputedStyle(document.querySelector('.frame')).getPropertyValue('--u'),
    texts: [...document.querySelectorAll('.screen div, .screen span, .screen button')].slice(0, 6).map((e) => ({ t: e.textContent.slice(0, 20), r: rect(e) })),
  }
})()
