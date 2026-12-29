import Image from './store-image'
import {useRef,useState} from 'react'
import {Plus,Eye,X,ArrowUpRight} from 'lucide-react'
import ProductPrice from './product-price'

export function itemLabel(item){
  const [name,...suffix]=item.name.split(' · ')
  const split=name.length>64?name.search(/\swith\s/i):-1
  const headline=split>8?name.slice(0,split):name
  const subtitle=name.slice(headline.length).trim()
  return {name,headline,subtitle,option:suffix.join(' · '),category:item.category?.split(' > ').at(-1)}
}

export default function ProductTile({item,heart,add,busy,compare}){
  const modal=useRef(null)
  const [preview,setPreview]=useState(false)
  const canAdd=item.currency==='USD' && item.in_stock!==false
  const {headline,option,category}=itemLabel(item)
  return <article className="tile">
    <a href={'/product/'+encodeURIComponent(item.slug)}>
      <div className="tileImage">
        <Image src={'/'+item.photo} width={640} height={640} loading="lazy" alt="" sizes="(max-width:820px) 46vw, (max-width:1120px) 30vw, 23vw"/>
        {item.original_cents>item.cents&&item.currency==='USD'&&<span>Offer</span>}
      </div>
      <div className="caption"><small>{category}</small>
        <h3 title={item.name}>{headline}</h3>{option&&<span>{option}</span>}
      </div>
    </a>
    {heart(item)}
    <button className="peek" aria-label={'Quick view '+item.name} onClick={()=>{setPreview(true);modal.current.showModal()}}>
      <Eye size={18}/><span>Quick view</span>
    </button>
    <dialog className="quickView" ref={modal} onClose={()=>setPreview(false)} aria-label={item.name}>
      {preview&&<>
        <button className="roundKey" aria-label="Close quick view" onClick={()=>modal.current.close()}><X/></button>
        <Image src={'/'+item.photo} alt={item.name} width={680} height={680}/>
        <section>
          <span className="eyebrow">{category}</span>
          <h2>{item.name}</h2>
          <strong><ProductPrice item={item}/></strong>
          {compare&&<button className="compareKey" onClick={()=>{modal.current.close();compare(item)}}>Compare products</button>}
          {item.description&&<p>{item.description}</p>}
          {canAdd&&<button disabled={busy} onClick={()=>{modal.current.close();add(item)}}>Add to bag</button>}
          <a href={'/product/'+encodeURIComponent(item.slug)}>View details <ArrowUpRight size={18}/></a>
        </section>
      </>}
    </dialog>
    <div className="tileActions">
      <strong><ProductPrice item={item}/></strong>
      {canAdd?<button aria-label={'Add '+item.name+' to cart'} disabled={busy} onClick={()=>add(item)}><Plus size={16}/><span>Add to bag</span></button>
        :<small>{item.in_stock===false?'Out of stock':'USD price pending'}</small>}
    </div>
  </article>
}
