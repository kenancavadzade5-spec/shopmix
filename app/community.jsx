'use client'
import {useEffect,useState,useRef} from 'react'
import {Star,Camera,MessageCircleQuestion,Lightbulb,Flag,ShieldCheck,X,ArrowUpRight,LockKeyhole} from 'lucide-react'
import './community.css'

const kinds={review:'Write a review',question:'Ask a question',suggestion:'Suggest an improvement',complaint:'Report a problem',mine:'My submissions'}
const ratings=[1,2,3,4,5]
function Stars({score}){
 return <span className="smStars" aria-label={score?score+' out of 5':'No ratings'}>{ratings.map(n=><Star key={n} size={17} fill={n<=Math.round(score)?'currentColor':'none'}/>)}</span>
}
export function useCommunity(product){
 const [data,setData]=useState(null)
 const [kind,tab]=useState('review')
 const [page,go]=useState(0)
 const [failed,fail]=useState(false)
 const [version,reload]=useState(0)
 useEffect(()=>{
   if(!product)return
   const controller=new AbortController()
   fail(false)
   setData(null)
   fetch('/auth/community?product='+product+'&kind='+kind+'&page='+page,{signal:controller.signal,cache:'no-store'})
     .then(r=>r.ok?r.json():Promise.reject()).then(value=>{if(!controller.signal.aborted)setData(value)})
     .catch(()=>{if(!controller.signal.aborted)fail(true)})
   return ()=>controller.abort()
 },[product,kind,page,version])
 const total=data?.counts.reduce((a,b)=>a+b,0)||0
 const score=total?data.counts.reduce((a,b,i)=>a+b*(5-i),0)/total:0
 return {kind,page,go,data,total,score,failed,retry:()=>reload(x=>x+1),switchTo:k=>{tab(k);go(0)}}
}
export function Summary({model:m}){
 return <div className="smSummary">
  <a href="#voices" onClick={()=>m.switchTo('review')}><Stars score={m.score}/>{m.total?m.score.toFixed(1)+' ('+m.total+')':m.data?'Rate this item':'Reviews'}</a>
  <a href="#voices" onClick={()=>m.switchTo('question')}><MessageCircleQuestion size={17}/> Q&amp;A{m.data?' ('+m.data.questions+')':''}</a>
 </div>
}
export function Specifications({item,label,extra}){
 const title=item.name
 const fields=[
   ['Category',label.category],['Option',label.option],
   ['Color',title.match(/^(Black|Blue|Orange|Gray|Pink|Yellow)\b/i)?.[0]],
   ['Capacity',title.match(/\d+\s?mL\b/i)?.[0]],
   ['Dimensions',title.match(/(?:\d+\s*×\s*)?\d+\s?cm\b/i)?.[0]],
   ['Size',title.match(/(?:Size |, )(44–45|XL|Medium)\b/i)?.[1]],
   ['Pack',title.match(/\d+ Pack\b/i)?.[0]],
   ['Style',title.match(/Style (\w+)/i)?.[1]],
   ['Power',title.match(/USB Rechargeable/i)?.[0]],['Item number','SM-'+item.id]
 ]
 const details=new Map(fields.filter(([,v])=>v))
 for(const line of (extra||'').split('\n')){
   const i=line.indexOf(':')
   if(i>0&&line.slice(i+1).trim())details.set(line.slice(0,i).trim(),line.slice(i+1).trim())
 }
 return <details open><summary>Product specifications</summary><dl className="specs">{[...details].map(([k,v])=><div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl></details>
}
async function resize(file){
 if(!/^image\/(jpeg|webp|png)$/.test(file.type)||file.size>8000000)throw Error()
 const img=await createImageBitmap(file)
 const canvas=document.createElement('canvas')
 const scale=Math.min(1,850/Math.max(img.width,img.height))
 canvas.width=Math.max(1,Math.round(img.width*scale))
 canvas.height=Math.max(1,Math.round(img.height*scale))
 const ctx=canvas.getContext('2d')
 ctx.fillStyle='white'
 ctx.fillRect(0,0,canvas.width,canvas.height)
 ctx.drawImage(img,0,0,canvas.width,canvas.height)
 img.close()
 for(const q of [.84,.68,.5,.32]){
   const result=canvas.toDataURL('image/jpeg',q).split(',')[1]
   if(result.length<=120000)return result
 }
 throw Error()
}
async function send(payload){
 const r=await fetch('/auth/community',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)})
 if(!r.ok)throw Error(r.status===401?'Please sign in again.':r.status===429?'Please wait an hour before posting again.':'Could not complete your request. Please try again.')
 return r.json()
}
function Compose({kind,product,signedIn,refresh}){
 const [stars,rate]=useState(0),[photo,setPhoto]=useState(null),[error,fail]=useState(''),[busy,wait]=useState(false)
 const [done,finish]=useState(false),[mine,list]=useState(null)
 const review=kind==='review',privateNote=['suggestion','complaint'].includes(kind)
 useEffect(()=>{
   if(kind==='mine'&&signedIn)send({op:'mine',product}).then(list).catch(e=>fail(e.message))
 },[kind,product,signedIn])
 if(!signedIn)return <><p>Sign in to continue. Your email stays private.</p><a className="btn" href="/login">Sign in <ArrowUpRight size={17}/></a></>
 if(kind==='mine')return <div>{error||(!mine?'Loading…':!mine.length?'No submissions for this item yet.':mine.map((row,i)=><article key={i}>
   <b>{row.kind} · {row.state}</b>{row.stars&&<Stars score={row.stars}/>}<p>{row.message}</p>{row.reply&&<blockquote>ShopMix · {row.reply}</blockquote>}
 </article>))}</div>
 if(done)return <p role="status">{privateNote?'Sent privately to ShopMix. Check My submissions for a reply.':'Thank you! Your post is awaiting review.'}</p>
 async function attach(e){
   const file=e.target.files[0]
   if(!file)return
   e.target.value=''
   wait(true);fail('')
   try{setPhoto(await resize(file))}catch{fail('Choose a smaller JPG, PNG or WebP image up to 8 MB.')}finally{wait(false)}
 }
 async function submit(e){
   e.preventDefault()
   const message=new FormData(e.currentTarget).get('message').trim()
   if(!review&&!message)return fail('Enter a message.')
   wait(true);fail('')
   try{await send({op:'submit',product,kind,message,photo,stars:stars||null});finish(true);refresh()}
   catch(err){fail(err.message)}finally{wait(false)}
 }
 return <form onSubmit={submit}>
   <p>{privateNote?'Private · Only you and ShopMix can see this message.':'Public after approval. Leave out personal information.'}</p>
   {review&&<>
     <div className="smRate">{ratings.map(n=><button type="button" aria-label={n+' stars'} aria-pressed={stars===n} key={n} onClick={()=>rate(n)}><Star size={30} fill={n<=stars?'currentColor':'none'}/></button>)}</div>
     <small>One review per item. Posting again replaces your previous review and photo.</small>
   </>}
   <textarea name="message" required={!review} maxLength={800} rows={5} aria-label="Message" placeholder={review?'What stood out? (optional)':kind==='question'?'What would you like to know?':'Tell us more…'}/>
   {review&&<label className="smUpload"><Camera size={18}/> Add a photo<input type="file" disabled={busy} accept="image/jpeg,image/png,image/webp" onChange={attach}/></label>}
   {photo&&<button type="button" className="smRemove" onClick={()=>setPhoto(null)}><img width="64" alt="Selected photo" src={'data:image/jpeg;base64,'+photo}/> Remove</button>}
   {error&&<p role="alert">{error}</p>}
   <button disabled={busy||(review&&!stars)}>{busy?'Please wait…':privateNote?'Send privately':'Submit for review'}</button>
 </form>
}
export default function Community({model:m,product,signedIn}){
 const dialog=useRef(null)
 const [kind,setKind]=useState(''),[photo,enlarge]=useState('')
 const {data,total,score}=m
 function open(k,image=''){setKind(k);enlarge(image);dialog.current.showModal()}
 const review=m.kind==='review'
 const count=review?total:data?.questions
 return <section id="voices">
   <div className="smHeading"><div><small>SHOPMIX COMMUNITY</small><h2>Customer voices</h2></div><button onClick={()=>open('mine')}>My submissions <ArrowUpRight size={16}/></button></div>
   <div className="smGrid">
     <div className="smScore">
       <div><strong>{total?score.toFixed(1):'—'}</strong> / 5</div><Stars score={score}/>
       <p>{data?(total?total+' customer rating'+(total===1?'':'s'):'No ratings yet'):'Customer ratings'}</p>
       {ratings.map((n,i)=><div className="smBar" key={n}>{6-n}<Star size={13} fill="currentColor"/><span><i style={{width:(total?data.counts[i]*100/total:0)+'%'}}/></span>{data?.counts[i]??'–'}</div>)}
       <button onClick={()=>open('review')}>Write a review</button>
     </div>
     <div className="smFeed">
       <div className="smTabs">{['review','question'].map((v,i)=><button key={v} aria-pressed={m.kind===v} onClick={()=>m.switchTo(v)}>{i?'Questions':'Reviews'} {data&&(i?data.questions:total)}</button>)}</div>
       {m.failed?<button onClick={m.retry}>Retry loading feedback</button>:!data?<p>Loading…</p>:!count?<div className="smEmpty">
         {review?<Camera/>:<MessageCircleQuestion/>}
         <h3>{review?'How did it work for you?':'Curious about this item?'}</h3>
         <p>{review?'Share your experience and a photo to help the next shopper.':'Ask ShopMix about sizing, materials or how to use it.'}</p>
         <button onClick={()=>open(m.kind)}>{review?'Add the first review':'Ask a question'}</button>
       </div>:<>
         {!review&&<button onClick={()=>open('question')}>Ask a question</button>}
         {data.posts.map(row=><article key={row.id}>
           {review&&<Stars score={row.stars}/>} {row.verified&&<b><ShieldCheck size={16}/> Verified purchase</b>}
           <small>{new Date(row.created_at).toLocaleDateString('en-US')}</small>
           <p>{row.message}</p>
           {row.photo&&<button className="smPicture" onClick={()=>open('photo',row.photo)}><img width="100" alt="Enlarge customer photo" src={'data:image/jpeg;base64,'+row.photo}/></button>}
           {row.reply&&<blockquote><b>ShopMix</b> · {row.reply}</blockquote>}
         </article>)}
         {count>6&&<div className="smTabs"><button disabled={!m.page} onClick={()=>m.go(m.page-1)}>Previous</button><button disabled={(m.page+1)*6>=count} onClick={()=>m.go(m.page+1)}>Next</button></div>}
       </>}
     </div>
   </div>
   <div className="smCare"><b><LockKeyhole size={17}/> Private feedback</b><button onClick={()=>open('suggestion')}><Lightbulb size={18}/> Suggest an improvement</button><button onClick={()=>open('complaint')}><Flag size={17}/> Make a complaint</button></div>
   <dialog ref={dialog} className="smDialog" aria-label={kinds[kind]||'Customer photo'} onClose={()=>setKind('')}>
    <div className="smHeading"><h3>{kinds[kind]||'Customer photo'}</h3><button aria-label="Close" onClick={()=>dialog.current.close()}><X/></button></div>
    {kind==='photo'?<img alt="Customer photo" src={'data:image/jpeg;base64,'+photo}/>:kind&&<Compose key={kind} kind={kind} product={product} signedIn={signedIn} refresh={m.retry}/>}
   </dialog>
 </section>
}