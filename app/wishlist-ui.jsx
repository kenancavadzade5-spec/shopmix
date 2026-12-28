'use client'
import {Feature} from './store-frame'
import ProductPrice from './product-price'
import {useEffect, useState, useRef} from 'react'
import Image from 'next/image'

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
      <svg width="21" height="21" viewBox="0 0 24 24" aria-hidden="true">
        <path d="M12 21 3.6 12.5C-2 6.4 6.2-.5 12 5.7 17.8-.5 26 6.4 20.4 12.5Z"
          stroke="currentColor" strokeWidth="1.8" fill={selected ? 'currentColor' : 'none'}/>
      </svg>{label && 'Wishlist'}
    </button>
  }
  return {ids, mode, heart, error}
}

const descriptions = {
  'sony-wh-ch720n':'Wireless headphones', 'nike-air-force-1':'Classic white sneakers',
  'apple-watch-se':'Smartwatch · 40 mm', 'the-ordinary-30-ml':'Face serum',
  'delonghi-magnifica-s':'Espresso machine', 'xiaomi-air-fryer':'Kitchen appliance'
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
      <div className="grid">{list.map(x => <article key={x.id}>
        {heart(x)}
        <a href={'/product/'+x.slug}><Image src={'/'+x.photo} width={456} sizes="(max-width: 820px) 44vw, (max-width: 1120px) 29vw, (max-width: 1440px) 17vw, 230px" height={300} alt=""/>{x.name}</a>
        <p>{descriptions[x.slug] || x.category}</p>
        <strong><ProductPrice item={x}/></strong>
        {typeof x.in_stock === 'boolean' && <small>{x.in_stock === false ? 'Out of stock' : 'In stock'}</small>}
        <button className="wishCart" disabled={busy || x.currency !== "USD" || x.in_stock === false} onClick={()=>add(x)}>
          {x.currency !== 'USD' ? 'USD price pending' : x.in_stock === false ? 'Unavailable' : 'Add to cart'}
        </button>
      </article>)}</div>}
    </>}
    <a href="/" className="continue">← Continue shopping</a>
    {mode === 'guest' && <p>Guest favorites are saved on this device only.</p>}
  </section>
}
