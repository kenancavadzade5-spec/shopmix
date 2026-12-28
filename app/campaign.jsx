'use client'

import {useRef,useState} from 'react'
import Image from 'next/image'
import {ArrowLeft,ArrowRight,ArrowUpRight,X} from 'lucide-react'

const stories=[
  {image:'pace',section:'Style',first:'Find your',last:'stride.',alt:'Ivory running shoe suspended against vivid orange',
    title:'One pair, three rhythms',body:'Start with a pale sneaker and let the rest follow the day. A cropped trouser keeps the shoe in view on the morning commute. For lunch, add a lightweight overshirt. At dusk, repeat one bright detail from the shoe in a bag or a cap.'},
  {image:'ritual',section:'Kitchen',first:'A slower',last:'morning.',alt:'Olive espresso machine in morning sunlight',
    title:'A corner for coffee',body:'Give the morning ritual a small, permanent home. Keep the machine beside a low stack of cups, leave enough room for the portafilter and collect the loose tools on a shallow tray. Warm stone and brushed metal catch the early light.'},
  {image:'wave',section:'Sound',first:'Set the',last:'tone.',alt:'Over-ear headphones against a cool blue backdrop',
    title:'Space to listen',body:'Build a listening spot around a comfortable seat, a lamp and one album. Give the headphones a dedicated place within reach. A soft rug and a curtain take the hard edges off the room when you switch to speakers.'}
]

const departments=[
  ['Style','fbecd737cf7a8d96',0],['Sound','7e6e989d3caf3475',2],['Beauty','7e14fdfbd3937788',3],
  ['Kitchen','b21959f78b116162',1],['Tech','a1546012b272234d',4],['Living','a68e34acda604d14',5]
]
const readings=[...stories,
  {title:'A quieter shelf',body:'Group daily essentials in order of use. A shallow tray keeps small bottles together, while a single hand towel adds texture to glass and ceramic.'},
  {title:'Less on the desk',body:'Route cables along the back edge, keep one charging spot and reserve the middle of the desk for the work in front of you. Take a minute at the end of the day to reset it.'},
  {title:'A study in texture',body:'Build a soft palette with three textures. Start with crisp cotton, add washed linen and finish with a heavier knit. Keep the tones close so the weave does the work.'}
]

export function StoryDialog({story,close}){
  const ref=useRef(null)
  const item=readings[story]
  const photo=departments.find(d=>d[2]===story)
  return <dialog ref={node=>{ref.current=node;if(node&&!node.open)node.showModal()}} className="storyDialog" onClose={close}>
    <button className="roundKey" aria-label="Close story" onClick={()=>ref.current.close()}><X/></button>
    <Image src={item.image?'/editorial/'+item.image+'.png':'/'+photo[1]+'.png'} alt="" width={720} height={480}/>
    <section><div className="kicker">Journal　/　{photo[0]}</div><h2>{item.title}</h2><p>{item.body}</p>
      <a href="/shipping">US delivery information ↗</a>
    </section>
  </dialog>
}

export function PreviewDepartments({onRead}){
  return <div className="departments">{departments.map(([label,image,id])=>
    <button key={label} onClick={()=>onRead(id)}>
      <Image src={'/'+image+'.png'} alt="" width={460} height={460} sizes="(max-width:820px) 36vw, 16vw"/>
      <span>{label}<ArrowUpRight size={18}/></span>
    </button>)}</div>
}

export function Campaign({onRead}){
  const [index,setIndex]=useState(0)
  const drag=useRef(null)
  const item=stories[index]
  function step(by){setIndex(i=>(i+by+stories.length)%stories.length)}
  return <section className={'campaign '+item.image} aria-label="Collection preview" aria-roledescription="carousel"
    onKeyDown={e=>{if(e.key==='ArrowRight')step(1);if(e.key==='ArrowLeft')step(-1)}}
    onTouchStart={e=>{drag.current=e.touches[0]}}
    onTouchEnd={e=>{
      if(!drag.current)return
      const end=e.changedTouches[0],dx=end.clientX-drag.current.clientX
      if(Math.abs(dx)>Math.max(55,Math.abs(end.clientY-drag.current.clientY)))step(dx<0?1:-1)
      drag.current=null
    }}>
    <Image key={item.image} src={'/editorial/'+item.image+'.png'} alt={item.alt} width={1536} height={1024} sizes="(max-width:820px) 100vw, 68vw" preload/>
    <div className="campaignCopy">
      <div className="kicker">0{index+1}　/　Collection preview</div>
      <h1 aria-live="polite" key={item.first}>{item.first}<em>{item.last}</em></h1>
      <button onClick={()=>onRead(index)}>Explore the edit <ArrowUpRight size={20}/></button>
    </div>
    <div className="sliderControls">
      <button onClick={()=>step(-1)} aria-label="Previous banner"><ArrowLeft/></button>
      <button onClick={()=>step(1)} aria-label="Next banner"><ArrowRight/></button>
    </div>
  </section>
}

export function Journal({onRead}){
  return <section id="journal"><div className="sectionTitle"><h2>The <em>journal</em></h2><span className="kicker">ShopMix　/　Vol. 01</span></div>
    <div className="stories">{[1,2,0].map(i=>{
      const item=stories[i]
      return <button key={i} onClick={()=>onRead(i)}>
        <Image src={'/editorial/'+item.image+'.png'} width={900} height={600} alt="" sizes="(max-width:820px) 88vw, 33vw"/>
        <span className="kicker">{item.section}　/　0{i+1}</span>
        <strong>{item.title} <ArrowUpRight/></strong>
      </button>
    })}</div>
  </section>
}
