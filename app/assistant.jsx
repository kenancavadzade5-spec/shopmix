'use client'
import {useEffect,useRef,useState} from 'react'
import {usePathname} from 'next/navigation'
import {Sparkles,X,ArrowUp,ArrowUpRight} from 'lucide-react'
import Image from './store-image'
import s from './assistant.module.css'

export default function Assistant(){
  const path=usePathname()
  const [settings,configure]=useState(null)
  const [open,toggle]=useState(false)
  const [messages,update]=useState([])
  const [busy,wait]=useState(false)
  const [draft,write]=useState('')
  const panel=useRef(null),thread=useRef(null)
  const visible=['/','/wishlist','/cart','/shipping','/refund','/profile'].includes(path)||path.startsWith('/product/')
  useEffect(()=>{
    if(!visible)return
    fetch('/api/shopmix-ai',{cache:'no-store'}).then(r=>r.json()).then(configure).catch(()=>{})
  },[visible])
  useEffect(()=>{
    if(open)thread.current?.scrollTo({top:thread.current.scrollHeight})
  },[open,messages,busy])
  if(!visible||!settings?.enabled)return null
  const ids=messages.findLast(m=>m.products?.length)?.products.map(p=>p.id)||[]
  async function send(value){
    const message=value.trim()
    if(busy||!message)return
    const history=messages.slice(-6).map(m=>[m.user?'customer':'assistant',m.text.slice(0,180)])
    wait(true)
    write('')
    update(old=>[...old.slice(-18),{user:true,text:message}])
    try{
      const res=await fetch('/api/shopmix-ai',{method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({message,ids,history,language:messages.findLast(m=>m.language)?.language}),signal:AbortSignal.timeout(28000)})
      if(!res.ok)throw Error(res.status)
      const data=await res.json()
      update(old=>[...old,data])
    }catch(e){
      update(old=>[...old,{text:e.message==='429'?'The chat limit has been reached. Please try again later.':e.message==='403'?'Chat is currently disabled.':'I couldn’t check the store. Please try again.'}])
    }finally{wait(false)}
  }
  return <>
    <button className={s.launch} aria-label="Open ShopMix AI" aria-expanded={open} onClick={()=>{panel.current.showModal();toggle(true)}}><Sparkles size={21}/><span>ShopMix AI</span></button>
    <dialog aria-label="ShopMix AI" className={s.panel} ref={panel} onClose={()=>toggle(false)}>
      <div className={s.head}><Sparkles/><div>ShopMix AI<small>{settings.demo?'Demo Mode · Live catalog':'Shopping assistant'}</small></div>
        <button aria-label="Close ShopMix AI" onClick={()=>panel.current.close()}><X size={19}/></button></div>
      <div className={s.thread} ref={thread} role="log" aria-live="polite">
        <p>Hi! I’m ShopMix AI. What’s on your mind?</p>
        {messages.map((m,i)=><div key={i} className={m.user?s.user:s.reply}>
          <p dir="auto" lang={m.language}>{m.text}{m.fallback&&<small>Catalog search · AI temporarily unavailable</small>}</p>
          {m.link&&<a href={m.link}>{m.policyLabel||'Read the full policy'} ↗</a>}
          {m.products?.map(x=><a className={s.card} key={x.id} href={'/product/'+encodeURIComponent(x.slug)}>
            <Image src={'/'+x.photo} width={72} height={72} alt=""/>
            <div>{x.name}<strong>{x.price}</strong><small>{x.category} · <bdi>{x.stock}</bdi></small></div><ArrowUpRight size={15}/>
          </a>)}
        </div>)}
        {busy&&<small>Thinking…</small>}
      </div>
      <div className={s.prompts}>{[ids.length>1?'Compare first two':'Under $25','Kitchen','Shipping costs','Returns'].map(t=>
        <button disabled={busy} key={t} onClick={()=>send(t)}>{t}</button>)}</div>
      <form className={s.input} onSubmit={e=>{e.preventDefault();send(draft)}}>
        <input aria-label="Message ShopMix AI" placeholder="Write a message…" maxLength={350} value={draft} onChange={e=>write(e.target.value)}/>
        <button aria-label="Send message" disabled={busy||!draft.trim()}><ArrowUp size={19}/></button>
      </form>
      <small className={s.note}>{settings.demo?'Catalog search only.':'Messages may be sent to OpenAI.'} Don’t share private details.</small>
    </dialog>
  </>
}
