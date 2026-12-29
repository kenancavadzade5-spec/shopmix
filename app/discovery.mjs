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
