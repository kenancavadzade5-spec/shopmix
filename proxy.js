import {NextResponse} from 'next/server'
export function proxy(request){
 // Supabase can return a PKCE code to the site root. Only resume a pending flow.
 const verifier=process.env.NODE_ENV==='development'?'sm-verifier':'__Host-sm-verifier'
 if(request.nextUrl.pathname==='/' && request.cookies.has(verifier) && request.nextUrl.searchParams.has('code')){
   const target=request.nextUrl.clone()
   target.pathname='/auth/callback'
   target.search=new URLSearchParams({code:request.nextUrl.searchParams.get('code')}).toString()
   const response=NextResponse.redirect(target,303)
   response.headers.set('Cache-Control','private, no-store')
   response.headers.set('Referrer-Policy','no-referrer')
   return response
 }
 const privatePage=['/login','/profile','/wishlist','/cart','/checkout','/payment','/admin'].includes(request.nextUrl.pathname)
 const nonce=btoa(crypto.randomUUID())
 const policy="default-src 'self'; script-src 'self' 'nonce-"+nonce+"' 'strict-dynamic' "+(process.env.NODE_ENV==='development'?"'unsafe-eval'":"")+"; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'"
 const headers=new Headers(request.headers)
 headers.set('Content-Security-Policy',policy)
 const res=NextResponse.next({request:{headers}})
 const sensitive=privatePage || request.nextUrl.searchParams.has('code')
 if(sensitive || process.env.VERCEL_ENV==='preview') res.headers.set('X-Robots-Tag','noindex, nofollow')
 if(sensitive) res.headers.set('Cache-Control','private, no-store')
 res.headers.set('Content-Security-Policy',policy)
 res.headers.set('X-Content-Type-Options','nosniff')
 res.headers.set('Referrer-Policy',sensitive?'no-referrer':'strict-origin-when-cross-origin')
 res.headers.set('Permissions-Policy','camera=(), microphone=(), geolocation=()')
 return res
}
export const config={matcher:['/','/product/:path*','/login','/profile','/wishlist','/cart','/checkout','/payment','/admin','/shipping','/refund','/privacy','/terms']}
