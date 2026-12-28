'use client'
import {Feature} from './store-frame'
import ProductTile from './product-tile'
import {Heart} from 'lucide-react'
import {useEffect, useState, useRef} from 'react'


export function useWishlist() {
  const [ids, setIds] = useState([])
  const [mode, setMode] = useState('loading')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(null)
  const locked = useRef(false)
  useEffect(() => {
    let active = true
    let version = 0
    async function load() {
      if (locked.current) return
      const current = ++version
      setMode('loading')
      setError('')
      try {
        const res = await fetch('/auth/wishlist', {cache:'no-store'})
        if (!res.ok && res.status !== 401) throw Error()
        const data = res.status === 401 ? {guest:true} : await res.json()
        if (!active || current !== version) return
        let list
        if (data.guest) {
          let local
          try { local = JSON.parse(localStorage.likes || '[]') } catch {}
          list = Array.isArray(local) ? local.reverse() : []
        } else list = data.map(row => row.product_id)
        setIds([...new Set(list.filter(Number.isInteger))])
        setMode(data.guest ? 'guest' : 'account')
      } catch {
        if (active && current === version) {
          setMode('failed')
          setError('Could not load your wishlist.')
        }
      }
    }
    const restore = e => { if (e.persisted) load() }
    const sync = e => { if (e.key === 'likes') load() }
    load()
    window.addEventListener('pageshow', restore)
    window.addEventListener('storage', sync)
    return () => {
      active = false
      window.removeEventListener('pageshow', restore)
      window.removeEventListener('storage', sync)
    }
  }, [])

  async function toggle(id) {
    if (locked.current || !['guest','account'].includes(mode)) return
    locked.current = true
    setBusy(id)
    setError('')
    const remove = ids.includes(id)
    const next = remove ? ids.filter(x => x !== id) : [id, ...ids]
    try {
      if (mode === 'guest') localStorage.likes = JSON.stringify([...next].reverse())
      else {
        const res = await fetch('/auth/wishlist?product=' + id, {
          method: remove ? 'DELETE' : 'POST'
        })
        if (!res.ok) throw Error()
      }
      setIds(next)
    } catch {
      setError('Could not update your wishlist. Please refresh and try again.')
    } finally {
      locked.current = false
      setBusy(null)
    }
  }
  function heart(item, label = false) {
    const selected = ids.includes(item.id)
    return <button type="button" className={'saveProduct' + (label ? ' labeled' : '')}
      aria-label={(selected ? 'Remove from wishlist: ' : 'Add to wishlist: ') + item.name}
      aria-pressed={selected} disabled={busy !== null || mode === 'loading' || mode === 'failed'}
      onClick={() => toggle(item.id)}>
      <Heart size={20} fill={selected?'currentColor':'none'}/>{label && 'Wishlist'}
    </button>
  }
  return {ids, mode, heart, error}
}

export function Favorites({saved, mode, heart, add, busy}) {
  const [sort, setSort] = useState('recent')
  const list = [...saved]
  if (sort === 'low') list.sort((a,b) => a.currency===b.currency ? a.cents - b.cents : a.currency==='USD'?-1:1)
  if (sort === 'high') list.sort((a,b) => a.currency===b.currency ? b.cents - a.cents : a.currency==='USD'?-1:1)
  if(!list.length && ['guest','account'].includes(mode)) return <Feature image="7e14fdfbd3937788" tag="SAVED" title="Keep it close.">
    <p>Your wishlist is empty. Tap the heart on an item to find it here later.</p>
    <a href="/" className="btn">Find a favorite</a>
    {mode==='guest'&&<small>Guest favorites are saved on this device only.</small>}
  </Feature>
  return <section className="favorites">
    <div><a href="/">Home</a> / Wishlist</div>
    <h1>Saved pieces</h1>
    <p>Keep your favorites in one place.</p>
    {mode === 'loading' ? <p role="status">Loading wishlist…</p> : mode === 'failed' ? null : <>
      <div className="wishTools">
        <span aria-live="polite">{list.length} saved {list.length === 1 ? 'item' : 'items'}</span>
        <select aria-label="Sort wishlist" value={sort} onChange={e=>setSort(e.target.value)}>
          <option value="recent">Sort: Recently added</option>
          <option value="low">Price: Low to high</option>
          <option value="high">Price: High to low</option>
        </select>
      </div>
      {list.length === 0 ? <div className="noWishes">Your wishlist is empty. Tap a heart to save a product.</div> :
      <div className="tiles">{list.map(x=><ProductTile key={x.id} item={x} {...{heart,add,busy}}/>)}</div>}
    </>}
    <a href="/" className="continue">← Continue shopping</a>
    {mode === 'guest' && <p>Guest favorites are saved on this device only.</p>}
  </section>
}
