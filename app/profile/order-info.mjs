export function orderNumber(id) {
  return '#' + id.replaceAll('-', '').slice(0, 8).toUpperCase()
}

export function statusColor(status) {
  switch (status.trim().toLowerCase()) {
    case 'delivered':
    case 'completed': return 'green'
    case 'cancelled':
    case 'canceled':
    case 'returned': return 'red'
    case 'pending confirmation':
    case 'pending': return 'amber'
    default: return 'blue'
  }
}

// Use only fields actually supplied with this order. Never infer shipping from elapsed time.
export function shipment(details) {
  const source = details.tracking || {}
  const clean = value => typeof value === 'string' ? value.trim() : ''
  const carrier = clean(source.carrier || details.carrier)
  const number = clean(source.number || details.tracking_number)
  const status = clean(source.status)
  let url = ''
  try {
    const parsed = new URL(clean(source.url || details.tracking_url))
    if (parsed.protocol === 'https:' && !parsed.username && !parsed.password) url = parsed.href
  } catch {}
  return {carrier, number, status, url}
}
