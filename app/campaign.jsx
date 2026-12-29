'use client'

import {useRef,useState} from 'react'
import Image from 'next/image'
import {ArrowLeft,ArrowRight,ArrowUpRight,X,BookOpen} from 'lucide-react'


const readings=[
 ['Tech cases','Pocket order','EVA accessory case','Keep small cables and adapters together in a zip case. Coil each cable loosely before packing it.'],
 ['Decor','In good company','Wooden figurines','A small wooden sculpture pairs well with a stack of books. Leave space around the silhouette so the figures stand out.'],
 ['Pet care','Water on the go','Dog water bottle','The curved drinking tray gives your dog a place to drink away from home. Pack fresh water before each walk.'],
 ['Stands','Hands free','Flexible phone stand','Clamp the base to a stable surface. Position the screen before settling in for a video call.'],
 ['Garden','Room to grow','Fabric grow bags','The side flap gives you access below the soil line. Leave room around each bag for watering.'],
 ['Kitchen','Paw prints','Embossing rolling pin','Roll out the dough evenly first. Dust the patterned roller lightly with flour and press once for a clear impression.'],
 ['Tools','Roll it up','Roll-up tool bag','Arrange hand tools in the individual pockets. Put the ones you reach for most at the opening end.']
].map(([section,title,product,body],i)=>({
 section,title,product,body,images:[...['310','312','203','013','02','021','103'][i]].map(j=>'/editorial/cj'+i+j+'.webp')
}))
export const departments=readings.slice(0,6).map(({section,images},i)=>[section,images[0],i])
const issues=[
 [1,'Decor','Good','company.','frame'],
 [0,'Tech cases','Pocket','order.','wave'],
 [2,'Pet care','Walk','ready.','ritual'],
 [5,'Kitchen','Paw','prints.','pace']
]
export function StoryDialog({story,close}){
  const item=readings[story]
  const [view,setView]=useState(0)
  return <dialog className="readSheet" ref={node=>{if(node&&!node.open)node.showModal()}} onClose={close}>
    <button className="round" aria-label="Close story" onClick={e=>e.currentTarget.closest('dialog').close()}><X/></button>
    <div className="sample">
      <Image src={item.images[view]} alt={item.product+' — view '+(view+1)} width={720} height={720}/>
      <div className="views">{item.images.map((src,i)=><button key={src} aria-pressed={i===view} aria-label={'View '+(i+1)} onClick={()=>setView(i)}><Image src={src} width={64} height={64} alt=""/></button>)}</div>
      <small>Collection preview · Styles and colors may vary</small>
    </div>
    <div><span className="eyebrow"><BookOpen/> {item.section}　/　CJ preview</span>
      <h2>{item.product}</h2><p>{item.body}</p>
      <details open><summary>Features</summary><p>{['Zip closure · Compact shell','Wood · Freestanding design','Integrated drinking tray · Handheld bottle','Clamp base · Flexible neck','Fabric sides · Access flap','Wooden roller · Raised paw pattern','Individual pockets · Roll-up closure'][story]}</p></details>
      <details><summary>Delivery</summary><p>Orders are paused. US delivery routes are under review.</p></details>
      <a href="/shipping">US delivery information <ArrowUpRight/></a>
    </div>
  </dialog>
}

export function PreviewDepartments({onRead}){
  return <div className="departments">{departments.map(([label,image,id])=>
    <button key={label} onClick={()=>onRead(id)}>
      <Image src={image} alt="" width={280} height={280} sizes="130px"/>
      <span>{label}<ArrowUpRight/></span>
    </button>)}</div>
}

export function Campaign({onRead,items}){
  const [index,setIndex]=useState(0)
  const start=useRef()
  const live=items.filter(p=>p.photo&&p.slug&&p.currency==='USD').slice(0,4)
  const slides=live.length?live.map((p,i)=>[i,p.category?.split(' > ').at(-1)||'Collection','In the','spotlight.',issues[i][4],p.name,'/'+p.photo]):
    issues.map(row=>[...row,readings[row[0]].product,readings[row[0]].images[0]])
  const [id,category,first,last,img,description,src]=slides[index%slides.length]
  const visit=k=>live.length?location.assign('/product/'+encodeURIComponent(live[k].slug)):onRead(k)
  const step=n=>setIndex(i=>(i+n+slides.length)%slides.length)
  return <div className="mosaic">
    <section className={'lead '+img} aria-roledescription="carousel" aria-label="Featured products"
      onKeyDown={e=>{if(e.key==='ArrowRight')step(1);if(e.key==='ArrowLeft')step(-1)}}
      onTouchStart={e=>{start.current=e.touches[0]}}
      onTouchEnd={e=>{
        if(!start.current)return
        const end=e.changedTouches[0],dx=end.clientX-start.current.clientX
        if(Math.abs(dx)>Math.max(50,Math.abs(end.clientY-start.current.clientY)))step(dx<0?1:-1)
        start.current=null
      }}>
      <Image key={img} src={src} width={900} height={600} sizes="(max-width:760px) 65vw, 45vw" alt={description} preload/>
      <div className="leadCopy" key={id} aria-live="polite">
        <span className="flag">{category}</span>
        <h1>{first}<br/>{last}</h1><p>{description}</p>
        <button onClick={()=>visit(id)}>{live.length?'View product':'Preview item'} <ArrowRight/></button>
      </div>
      <div className="pager">
        <button aria-label="Previous banner" onClick={()=>step(-1)}><ArrowLeft/></button>
        {slides.map(([k,label],i)=><button key={k} aria-label={label} aria-pressed={i===index} onClick={()=>setIndex(i)}/>)}
        <button aria-label="Next banner" onClick={()=>step(1)}><ArrowRight/></button>
      </div>
    </section>
    <div className="pair">
      {[1,2].map(n=>slides[(index+n)%slides.length]||issues[n]).map(([k,label,,,image,,photo],n)=>
        <button className={'mini '+image} key={n} onClick={()=>visit(k)}>
          <Image src={photo} alt="" width={540} height={360} sizes="(max-width:760px) 46vw, 24vw"/>
          <span>{label}<ArrowUpRight/></span>
        </button>)}
    </div>
  </div>
}
