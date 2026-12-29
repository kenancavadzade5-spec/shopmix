function words(value){
  return value.toLowerCase().normalize('NFKD').replace(/\p{M}/gu,'').match(/[\p{L}\p{N}]+/gu)||[]
}

export function matching(items,query){
  const terms=words(query)
  if(!terms.length)return query.trim()?[]:items.slice()
  return items.filter(item=>{
    const text=words(item.name+' '+(item.category||'')).join(' ')
    return terms.every(term=>text.includes(term))
  })
}

export function regularPrice(item){
  return item.currency==='USD' && item.minimum_cents>0 && item.original_cents>item.cents
    ? item.original_cents : item.cents
}

export function under(item,dollars){
  const cents=regularPrice(item)
  return item.currency==='USD' && Number.isSafeInteger(cents) && cents>0 && cents<100*dollars
}

export function recentItems(items,ids){
  if(!Array.isArray(ids))return []
  const byId=new Map(items.map(item=>[item.id,item]))
  return Array.from(new Set(ids)).map(id=>byId.get(id)).filter(Boolean).slice(0,6)
}

export function related(items,current){
  const tokens=new Set(words(current.name).filter(t=>t.length>3))
  function score(x){
    const shared=new Set(words(x.name).filter(t=>tokens.has(t)))
    return (x.category===current.category?10:0)+Math.min(8,shared.size*2)
  }
  return items.filter(x=>x.id!==current.id&&x.in_stock!==false&&x.currency===current.currency)
    .sort((a,b)=>score(b)-score(a)||Math.abs(regularPrice(a)-regularPrice(current))-Math.abs(regularPrice(b)-regularPrice(current)))
}
