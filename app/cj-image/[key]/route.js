import {imageURL} from '../../admin/cj.mjs'

export async function GET(request,{params}) {
  const {key}=await params
  if (!/^[A-Za-z0-9_-]{1,1400}$/.test(key)) return new Response(null,{status:404})
  const url=imageURL(Buffer.from(key,'base64url').toString())
  if (!url) return new Response(null,{status:404})
  const response=await fetch(url,{redirect:'error',signal:AbortSignal.timeout(10000),cache:'no-store'}).catch(()=>null)
  if (!response?.body) return new Response(null,{status:502})
  const type=response.headers.get('content-type')?.split(';')[0]
  const limit=8*1024*1024
  if (!response.ok || !/^image\/(jpeg|webp|png|avif)$/.test(type)) {
    await response.body.cancel()
    return new Response(null,{status:404})
  }
  if (Number(response.headers.get('content-length'))>limit) {
    await response.body.cancel()
    return new Response(null,{status:413})
  }
  const chunks=[]
  let size=0
  try {
    for await (const chunk of response.body) {
      size+=chunk.length
      if (size>limit) return new Response(null,{status:413})
      chunks.push(chunk)
    }
  } catch { return new Response(null,{status:502}) }
  return new Response(Buffer.concat(chunks),{headers:{
    'Content-Type':type,'X-Content-Type-Options':'nosniff',
    'Content-Security-Policy':"default-src 'none'; sandbox",
    'Cache-Control':'public, max-age=86400'
  }})
}
