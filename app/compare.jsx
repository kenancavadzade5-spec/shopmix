import Image from './store-image'
import {useState} from 'react'
import ProductPrice from './product-price'
import {itemLabel} from './product-tile'
import {regularPrice} from './discovery.mjs'
import {money} from './money.mjs'

export default function Compare({items,first}){
  const options=items.filter(x=>x.id!==first.id).sort((a,b)=>
    Number(b.category===first.category)-Number(a.category===first.category)||
    Math.abs(regularPrice(a)-regularPrice(first))-Math.abs(regularPrice(b)-regularPrice(first)))
  const [other,choose]=useState(options[0])
  if(!other)return null
  const delta=regularPrice(other)-regularPrice(first)
  return <>
    <label className="compareSelect">Compare with
      <select value={other.id} onChange={e=>choose(options[e.target.selectedIndex])}>
        {options.map(x=><option key={x.id} value={x.id}>{x.name}</option>)}
      </select>
    </label>
    <div className="comparePair">
      {[first,other].map(x=><section key={x.id}>
        <a href={'/product/'+encodeURIComponent(x.slug)}>
          <Image src={'/'+x.photo} width={320} height={320} alt=""/>
          <small>{itemLabel(x).category}</small>
          <strong>{x.name}</strong>
        </a>
        <ProductPrice item={x}/>
        {x.in_stock===false&&<small>Out of stock</small>}
        {x.description&&<details><summary>Details</summary><p>{x.description}</p></details>}
      </section>)}
    </div>
    <p aria-live="polite">{first.currency==='USD'&&other.currency==='USD'&&Number.isSafeInteger(delta)
      ? delta===0?'Same price before conditional offers':'The second item costs '+money(Math.abs(delta),'USD')+(delta>0?' more':' less')+' before conditional offers.'
      : 'Check the currency on each item.'}</p>
  </>
}
