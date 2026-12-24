import {imageURL} from '../../admin/cj.mjs'

export async function GET(request,{params}) {
  const {key}=await params
  if (!/^[A-Za-z0-9_-]{1,1400}$/.test(key)) return new Response(null,{status:404})
  const url=imageURL(Buffer.from(key,'base64url').toString())
  if (!url) return new Response(null,{status:404})
  const response=await fetch(url,{redirect:'error',signal:AbortSignal.timeout(10000),cache:'no-store'})
  const type=response.headers.get('content-type')?.split(';')[0]
  if (!response.ok || !/^image\/(jpeg|webp|png|avif)$/.test(type)) return new Response(null,{status:404})
  const chunks=[]
  let size=0
  for await (const chunk of response.body) {
    size+=chunk.length
    if (size>8*1024*1024) return new Response(null,{status:413})
    chunks.push(chunk)
  }
  return new Response(Buffer.concat(chunks),{headers:{
    'Content-Type':type,'X-Content-Type-Options':'nosniff',
    'Content-Security-Policy':"default-src 'none'; sandbox",
    'Cache-Control':'public, max-age=86400'
  }})
}
