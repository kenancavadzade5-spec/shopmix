'use client'
import Image from 'next/image'
import {useState} from 'react'

const originals=new Map([
  ['/cj-image/aHR0cHM6Ly94ZmZiYmhhbmd6aG91Lm9zcy1jbi1oYW5nemhvdS5hbGl5dW5jcy5jb20vcHJvZHVjdC8zRUFBNzQ2U1JYOEM5ODk1RTFONzg4VDBDMC5qcGc','/brush-blue.webp'],
  ['/cj-image/aHR0cHM6Ly94ZmZiYmhhbmd6aG91Lm9zcy1jbi1oYW5nemhvdS5hbGl5dW5jcy5jb20vcHJvZHVjdC81WjdYTjVBMjlWOENXOEc2V1hLRFczRzA5WS5qcGc','/curl-set-black.webp']
])
export default function StoreImage({src:source,alt,...props}){
  const src=originals.get(source)||source
  const [failure,setFailure]=useState(null)
  const [loaded,setLoaded]=useState(null)
  const step=failure?.src===src?failure.step:0
  if(step===2)return <Image {...props} src="/image-unavailable.svg" unoptimized
    alt={alt?alt+' — image unavailable':'Image unavailable'}/>
  return <Image {...props} data-loading={loaded!==src} onLoad={()=>setLoaded(src)} key={step} src={src} alt={alt} unoptimized={step===1}
    onError={()=>setFailure({src,step:step===0&&src.startsWith('/cj-image/')?1:2})}/>
}
