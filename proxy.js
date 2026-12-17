import {NextResponse} from 'next/server'
export function proxy(request){
 const nonce=btoa(crypto.randomUUID())
 const policy="default-src 'self'; script-src 'self' 'nonce-"+nonce+"' 'strict-dynamic' "+(process.env.NODE_ENV==='development'?"'unsafe-eval'":"")+"; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'"
 const headers=new Headers(request.headers)
 headers.set('Content-Security-Policy',policy)
 const res=NextResponse.next({request:{headers}})
 res.headers.set('Content-Security-Policy',policy)
 res.headers.set('X-Content-Type-Options','nosniff')
 res.headers.set('Referrer-Policy','strict-origin-when-cross-origin')
 res.headers.set('Permissions-Policy','camera=(), microphone=(), geolocation=()')
 return res
}
export const config={matcher:['/','/product/:path*','/login','/profile','/wishlist','/cart']}
