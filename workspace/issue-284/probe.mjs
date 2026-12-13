const statuses = []
for (let i = 0; i < 12; i++) {
  const r = await fetch('http://localhost:5174/api/guest', { method: 'POST' })
  statuses.push(`${r.status}${r.headers.get('retry-after') ? ' ra=' + r.headers.get('retry-after') : ''}`)
}
console.log('no header:', statuses.join(' '))

const withIp = []
for (let i = 0; i < 12; i++) {
  const r = await fetch('http://localhost:5174/api/stats', {
    headers: { 'CF-Connecting-IP': '198.51.100.55' },
  })
  withIp.push(r.status)
}
console.log('with header:', withIp.join(' '))
