// The cart RPC merges quantities using greatest(), so retrying is idempotent.
export async function resumeCart(cart, storage, request, selected) {
  const saved = storage.getItem('cart')
  if (!saved || cart.guest) return cart
  const items = selected ?? JSON.parse(saved)
  const merged = await request({op:'merge',items})
  if (!Object.entries(items).every(([id,qty]) =>
    [...merged.items,...(merged.saved || [])].some(item => String(item.id) === id && item.qty >= qty)
  )) throw Error('Incomplete cart merge')
  if (storage.getItem('cart') === saved) {
    const remaining = JSON.parse(saved)
    for (const [id,qty] of Object.entries(items)) {
      if (remaining[id]===qty) delete remaining[id]
    }
    if (!Object.keys(remaining).length) storage.removeItem('cart')
    else if (selected) storage.setItem('cart', JSON.stringify(remaining))
  }
  return merged
}
