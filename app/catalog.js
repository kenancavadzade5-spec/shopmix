import {cache} from 'react'
// Explicit currency is required for sales. Older catalogs are display-only.
export const catalog=cache(async()=>{
  const items=[]
  for(let offset=0; ; offset+=100) {
    const base='https://vcgtmonpbeleckvpszjd.supabase.co/rest/v1/'
    const query='?order=id&limit=100&offset='+offset
    const load=path=>fetch(base+path+query,{headers:{apikey:'sb_publishable_nzqvQAv8PkV-Risk834AKA_jrzgylAC'},cache:'no-store',signal:AbortSignal.timeout(5000)}).catch(()=>null)
    let res=await load('rpc/shopmix_storefront')
    if(res?.status===404) res=await load('rpc/shopmix_catalog')
    if(res?.status===404) res=await load('products')
    if(!res?.ok) {
      if(offset) throw Error('Catalog unavailable')
      const fallback=await fetch('https://shopmix-api.onrender.com/products',{cache:'no-store',signal:AbortSignal.timeout(4000)})
      if(!fallback.ok) throw Error('Catalog unavailable')
      const rows=await fallback.json()
      if(rows.some(row=>!row.currency)) throw Error('Catalog currency unavailable')
      return rows
    }
    const rows=await res.json()
    for(const {id,slug,name,category,cents,photo,original_cents=null,minimum_cents=0,currency='AZN',description,seo_title,seo_description} of rows)
      items.push({id,slug,name,category,cents,photo,currency,original_cents,minimum_cents,description,seo_title,seo_description})
    if(rows.length<100) return items.sort((a,b)=>Number(b.currency==='USD')-Number(a.currency==='USD'))
  }
})
