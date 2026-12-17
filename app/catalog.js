import {cache} from 'react'
export const origin=new URL(process.env.SITE_URL || (process.env.VERCEL_PROJECT_PRODUCTION_URL?'https://'+process.env.VERCEL_PROJECT_PRODUCTION_URL:'http://localhost:3000'))
export const catalog=cache(async()=>{
 try{
 const res=await fetch('https://shopmix-api.onrender.com/products',{next:{revalidate:60},signal:AbortSignal.timeout(4000)})
 if(res.ok)return await res.json()
 }catch{}
 // Read the same RLS-protected catalog during a Render cold start.
 const res=await fetch('https://vcgtmonpbeleckvpszjd.supabase.co/rest/v1/products?select=id,slug,name,category,cents,photo&order=id&limit=100',{headers:{apikey:'sb_publishable_nzqvQAv8PkV-Risk834AKA_jrzgylAC'},next:{revalidate:60},signal:AbortSignal.timeout(5000)})
 if(!res.ok)throw Error('Catalog unavailable')
 return res.json()
})
