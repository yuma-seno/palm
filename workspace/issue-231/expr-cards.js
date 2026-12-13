(() => {
  const r = (el) => { const b = el.getBoundingClientRect(); return { left: +b.left.toFixed(1), top: +b.top.toFixed(1), right: +b.right.toFixed(1), bottom: +b.bottom.toFixed(1), w: +b.width.toFixed(1), h: +b.height.toFixed(1) } }
  const cards = [...document.querySelectorAll('[class*="card"], [data-card]')].slice(0, 0)
  const all = [...document.querySelectorAll('div')].filter((el) => {
    const b = el.getBoundingClientRect()
    return b.width > 60 && b.width < 200 && b.height > 60 && b.height < 320 && b.top > 400
  })
  return {
    viewport: { w: window.innerWidth, h: window.innerHeight },
    screen: r(document.querySelector('.screen')),
    candidates: all.slice(0, 8).map((el) => ({ box: r(el), style: el.getAttribute('style')?.slice(0, 120) })),
  }
})()
