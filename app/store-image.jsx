'use client'
import Image from 'next/image'
import {useState} from 'react'

export default function StoreImage({src,alt,...props}){
  const [failure,setFailure]=useState(null)
  const step=failure?.src===src?failure.step:0
  if(step===2)return <Image {...props} src="/image-unavailable.svg" unoptimized
    alt={alt?alt+' — image unavailable':'Image unavailable'}/>
  return <Image {...props} key={step} src={src} alt={alt} unoptimized={step===1}
    onError={()=>setFailure({src,step:step===0&&src.startsWith('/cj-image/')?1:2})}/>
}
